#!/usr/bin/python3
import datetime
import io
import zipfile
from urllib.request import urlopen
from http.client import HTTPException
import fcntl
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time

from proxy import config
from ports import configure_ports

ROOT = Path(__file__).resolve().parent
REPOS = {'portfolio':'portfolio','planner':'Planner','money':'money','storage':'storage-'}
PROXY = 'ghcr.io/sagernet/sing-box:v1.12.22'
os.umask(0o077)


def run(*args, capture=False, **kwargs):
    if capture:
        kwargs["stdout"] = subprocess.PIPE
    return subprocess.run(args, check=True, text=True, **kwargs).stdout


def write(path, value):
    path=Path(path)
    tmp=path.with_suffix(path.suffix+'.tmp')
    tmp.write_text(value)
    tmp.replace(path)


def settings():
    return dict(line.split('=',1) for line in Path('.env').read_text().splitlines() if line)


def set_env(**values):
    write('.env',''.join(f'{k}={v}\n' for k,v in (settings()|values).items()))


def compose(*args, tag=None, **kw):
    env=os.environ.copy()
    if tag:
        env['RELEASE']=tag
    override=['-f','compose.override.yml'] if Path('compose.override.yml').exists() else []
    return run('docker','compose','-f','compose.yml',*override,*args,env=env,**kw)


def configure():
    if Path('.env').exists():
        return
    domain=input('Root domain without https:// (DNS must point to this host): ').lower().strip().rstrip('.')
    if len(domain)>253 or not re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}',domain):
        raise SystemExit('Invalid domain')
    password=getpass.getpass('Owner password (12–128 characters): ')
    if not 12<=len(password.strip())<=128 or password!=getpass.getpass('Repeat password: '):
        raise SystemExit('Passwords differ or length is invalid')
    salt=secrets.token_hex(20)
    digest=hashlib.pbkdf2_hmac('sha512',password.encode(),salt.encode(),100000,32).hex()
    owner=f'SITE_ORIGIN=https://{domain}\nINITIAL_LOCK={salt}:{digest}\n'
    for app in REPOS:
        directory=Path('data')/app
        directory.mkdir(parents=True,exist_ok=True)
        os.chown(directory,10001,10001)
        if app!='portfolio':
            key=secrets.token_hex(32)
            owner+=f'{app.upper()}_KEY={key}\n'
            write(app+'.env',f'PUBLIC_ORIGIN=https://{domain}\nHUB_KEY={key}\n')
    write('portfolio.env',owner)
    write('.env',f'DOMAIN={domain}\nRELEASE=initial\n')
    print('DNS records needed:',domain,*(name+'.'+domain for name in ('planner','money','storage')))


XRAY_VERSION = 'v26.11.9'
XRAY_BIN = {
    'x86_64': ('64','b651f7e1d9966ee2c1b1ee1bf8b52c72771824d3065dce96bbc8bcc19ed95f82'),
    'aarch64': ('arm64-v8a','64ed6858982a7f5eb85d88b811089063bd4f17561f4c8f44e0f1dc8e6f6430be')
}


def xray_image():
    image='zhivar-xray:'+XRAY_VERSION
    try:
        run('docker','image','inspect',image,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        return image
    except subprocess.CalledProcessError:
        pass
    if os.uname().machine not in XRAY_BIN:
        raise SystemExit('XHTTP requires amd64 or arm64.')
    arch,digest=XRAY_BIN[os.uname().machine]
    url=f'https://github.com/XTLS/Xray-core/releases/download/{XRAY_VERSION}/Xray-linux-{arch}.zip'
    print('Downloading Xray from GitHub…',flush=True)
    with tempfile.TemporaryDirectory(dir=ROOT) as folder:
        root=Path(folder)
        with urlopen(url,timeout=90) as response:
            archive=response.read(64*1024**2)
        if hashlib.sha256(archive).hexdigest()!=digest:
            raise SystemExit('Xray checksum mismatch. Installation stopped.')
        with zipfile.ZipFile(io.BytesIO(archive)) as package:
            package.extract('xray',root)
        (root/'xray').chmod(0o755)
        (root/'Dockerfile').write_text('FROM scratch\nCOPY xray /xray\nENTRYPOINT ["/xray"]\n')
        run('docker','build','-t',image,folder)
    return image


PROBE = """
import httpx, os, sys, time
host=sys.argv[1] or os.environ.get('TELEGRAM_SOCKS_HOST')
if not host:
    sys.exit(1)
for attempt in range(3):
    try:
        with httpx.Client(proxy='socks5://'+host+':1080',trust_env=False,timeout=12) as client:
            response=client.get('https://api.telegram.org/')
            if response.status_code in (200,301,302,307,308):
                sys.exit(0)
    except httpx.HTTPError:
        pass
    time.sleep(1)
sys.exit(1)
"""


def check_proxy(host=''):
    print('Testing Telegram HTTPS from Storage via SOCKS…',flush=True)
    try:
        compose('exec','-T','storage','python','-c',PROBE,host,timeout=65)
    except (subprocess.CalledProcessError,subprocess.TimeoutExpired):
        raise SystemExit('Telegram unreachable through proxy. Check the link, server time and network. No token requested.') from None
    print('Telegram HTTPS OK via proxy.')


def confirm(prompt):
    while True:
        answer=input(prompt+' [y/N] ').strip().lower()
        if answer in ('y','yes'):
            return True
        if answer in ('','n','no'):
            return False
        print('Please enter y or n.')


def proxy():
    print('Paste your VLESS link in the next hidden field. Enter alone cancels.',flush=True)
    link=getpass.getpass('VLESS link (or DIRECT to disable proxy): ').strip()
    if not link:
        raise SystemExit('Proxy setup cancelled. Settings unchanged.')
    if link=='DIRECT':
        if settings().get('SOCKS_HOST'):
            if not confirm('Disable proxy and connect directly?'):
                return
            compose('rm','-sf','tunnel')
        set_env(COMPOSE_PROFILES='',SOCKS_HOST='',TUNNEL_IMAGE='')
        Path('tunnel.json').unlink(missing_ok=True)
        compose('up','-d','--force-recreate','storage')
        return
    try:
        doc=config(link)
    except (ValueError,TypeError,KeyError,AttributeError):
        raise SystemExit('Invalid VLESS link. Check TLS/Reality, XHTTP mode, key, short ID and extra.') from None
    use_xray='streamSettings' in doc['outbounds'][0]
    candidate=ROOT/'candidate.json'
    name='zhivar-check-'+secrets.token_hex(5)
    try:
        image=xray_image() if use_xray else PROXY
        write(candidate,json.dumps(doc))
        os.chown(candidate,10001,10001)
        args=['docker','run','--rm','--read-only','--cap-drop=ALL','--user','10001:10001',
              '--security-opt','no-new-privileges:true','-v',str(candidate)+':/config.json:ro']
        validate=['run','-test'] if use_xray else ['check']
        run(*args,'--network','none',image,*validate,'-c','/config.json',
            stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        run(*args,'-d','--name',name,'--network','zhivar_tunnel',image,'run','-c','/config.json',
            stdout=subprocess.DEVNULL)
        try:
            check_proxy(name)
        finally:
            subprocess.run(['docker','rm','-f',name],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        previous_env=Path('.env').read_text()
        previous=Path('tunnel.json').read_text() if Path('tunnel.json').is_file() else None
        candidate.replace('tunnel.json')
    except (subprocess.CalledProcessError,OSError,HTTPException,zipfile.BadZipFile):
        raise SystemExit('Proxy download, validation or startup failed. Previous settings kept.') from None
    finally:
        candidate.unlink(missing_ok=True)
    try:
        set_env(COMPOSE_PROFILES='proxy',SOCKS_HOST='tunnel',TUNNEL_IMAGE=image)
        compose('up','-d','--force-recreate','tunnel')
        compose('up','-d','--force-recreate','--wait','storage')
        check_proxy()
    except (subprocess.CalledProcessError,SystemExit,KeyboardInterrupt):
        print('Activation failed. Restoring prior proxy settings.')
        try:
            compose('rm','-sf','tunnel')
        except subprocess.CalledProcessError:
            print('Could not remove temporary tunnel. Check Docker status.')
        write('.env',previous_env)
        if previous is not None:
            write('tunnel.json',previous)
            os.chown('tunnel.json',10001,10001)
        else:
            Path('tunnel.json').unlink(missing_ok=True)
        if settings().get('SOCKS_HOST'):
            compose('up','-d','--force-recreate','tunnel')
        compose('up','-d','--force-recreate','storage')
        raise SystemExit('Proxy was not activated. No token requested.') from None


def telegram():
    if settings().get('SOCKS_HOST'):
        check_proxy()
    elif not confirm('No proxy active. Connect to Telegram DIRECTLY?'):
        print('Telegram setup skipped. Run sudo zhivar proxy && sudo zhivar proxy-test && sudo zhivar telegram')
        return
    compose('stop','storage')
    try:
        compose('run','--rm','--no-deps','storage','python','telegram_setup.py')
    finally:
        compose('up','-d','storage')


def backup():
    directory=Path('backups')
    directory.mkdir(exist_ok=True)
    stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')
    with tempfile.TemporaryDirectory(dir=directory) as tmp:
        for app in REPOS:
            src=Path('data')/app
            dst=Path(tmp)/app
            dst.mkdir()
            for p in src.iterdir():
                if p.is_symlink():
                    continue
                if p.suffix in ('.sqlite','.sqlite3'):
                    with sqlite3.connect(p) as db, sqlite3.connect(dst/p.name) as dest:
                        db.backup(dest)
                elif p.name=='media':
                    shutil.copytree(p,dst/p.name,symlinks=True)
        archive=shutil.make_archive(str(directory/('snapshot-'+stamp)), 'gztar',tmp)
    print(archive)
    for old in sorted(directory.glob('snapshot-*.tar.gz'))[:-14]:
        old.unlink()


def verify(tag):
    configure_ports(ROOT,settings()['DOMAIN'],write)
    compose('up','-d','--wait','--wait-timeout','125',tag=tag)
    # Check HTTP roots and dependency connectivity without sending any user data.
    test="""const base='http://127.0.0.1:3824';
    for (const p of ['/','/login','/manifest.webmanifest','/apps/planner/','/apps/money/','/apps/storage/']){
      const r=await fetch(base+p,{redirect:'manual'});
      if(r.status!==(p.startsWith('/apps/')?303:200))throw Error(p);
    }
    for(const n of ['PLANNER','MONEY','STORAGE']){
      const r=await fetch(process.env[n+'_URL']+'/',{headers:{'X-Hub-Key':process.env[n+'_KEY']}});
      if(!r.ok||!(await r.text()).includes('data-hub'))throw Error(n)
    }"""
    compose('exec','-T','portfolio','node','--input-type=module','-e',test,tag=tag)


ARCHIVES = {
    'node:24-bookworm-slim': (4, '3648e2df08040ebf8fbcd279c15b3381ca03d19dc103b65bfbb8e563f402869d'),
    'python:3.12-slim': (2, 'bbe9d542327ac1e12dc03ffc3971dc964e11c62524caa16beafa3e9019414ddf'),
    'caddy:2-alpine': (2, '2fd14942c1601bb43703b80f9b347ecaa6b1ae9824b5d938d3a0ec92287d9758'),
}
BASE_URL = 'https://raw.githubusercontent.com/Zhivar84/portfolio/6a58db710d8b750831f11d9dc316dc6d1db5099e'


def github_image(image):
    if image not in ARCHIVES or os.uname().machine != 'x86_64':
        return False
    parts, expected = ARCHIVES[image]
    name = image.split(':')[0] + '-amd64.tar.gz'
    print('Trying GitHub:', name, flush=True)
    try:
        with tempfile.TemporaryDirectory(dir=ROOT) as folder:
            archive = Path(folder)/name
            digest = hashlib.sha256()
            with archive.open('wb') as out:
                for i in range(parts):
                    with urlopen(f'{BASE_URL}/{name}.{i:02}',timeout=60) as response:
                        while block := response.read(1024*1024):
                            digest.update(block)
                            out.write(block)
            if digest.hexdigest() != expected:
                raise ValueError('Archive checksum mismatch')
            run('docker','load','-i',str(archive))
            run('docker','image','inspect',image,stdout=subprocess.DEVNULL)
            return True
    except (OSError, HTTPException, ValueError, subprocess.CalledProcessError) as error:
        print('GitHub image unavailable:',error)
        return False


def resolve_image(image):
    sources = [image, 'mirror.gcr.io/library/'+image, 'public.ecr.aws/docker/library/'+image]
    for source in sources:
        try:
            run('docker','image','inspect',source,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            return source
        except subprocess.CalledProcessError:
            pass
    if github_image(image):
        return image
    for source in sources:
        print('Trying',source,flush=True)
        try:
            run('docker','pull',source,timeout=600)
            return source
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            continue
    raise SystemExit(f'Cannot download {image}. Check registry access or docker load the official image and retry.')


def update(install=False):
    old=settings()['RELEASE']
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        commits={}
        for name,remote in REPOS.items():
            repo='https://github.com/Zhivar84/'+remote+'.git'
            commits[name]=run('git','ls-remote','--exit-code',repo,'refs/heads/main',capture=True).split()[0]
        manifest=json.dumps(commits,sort_keys=True)
        tag=hashlib.sha256(manifest.encode()).hexdigest()[:20]
        if old==tag:
            if install:
                verify(tag)
            print('Already current:',tag)
            return
        if tag==settings().get('REJECTED'):
            print('Skipping failed or rolled-back release',tag)
            return
        bases={'Portfolio':resolve_image('node:24-bookworm-slim'),
               'Python':resolve_image('python:3.12-slim')}
        caddy=resolve_image('caddy:2-alpine')
        for name,remote in REPOS.items():
            repo='https://github.com/Zhivar84/'+remote+'.git'
            dest=Path(temp)/name
            run('git','clone','-q','--depth=1','-b','main',repo,str(dest))
            if run('git','-C',str(dest),'rev-parse','HEAD',capture=True).strip()!=commits[name]:
                raise SystemExit('Branch changed during build. Retry on next cycle.')
            recipe='Portfolio' if name=='portfolio' else 'Python'
            run('docker','build','--secret','id=trust,src=/etc/ssl/certs/ca-certificates.crt',
                '--build-arg','BASE_IMAGE='+bases[recipe],
                '-f',recipe+'.Dockerfile','-t','zhivar-'+name+':'+tag,str(dest))
    if old!='initial':
        backup()
    set_env(CADDY_IMAGE=caddy)
    try:
        verify(tag)
    except (subprocess.CalledProcessError,KeyboardInterrupt):
        if old!='initial':
            print('Health check failed. Rolling back.')
            verify(old)
            set_env(REJECTED=tag)
        raise
    write('release-'+tag+'.json',manifest)
    set_env(PREVIOUS=old,RELEASE=tag,REJECTED='')
    print('Healthy release:',tag)
    for file in ROOT.glob('release-*.json'):
        obsolete=file.stem[8:]
        if obsolete not in (old,tag) and re.fullmatch('[a-f0-9]{20}',obsolete):
            for name in REPOS:
                subprocess.run(['docker','image','rm','zhivar-'+name+':'+obsolete],check=False)
            file.unlink()


def rollback():
    old=settings().get('PREVIOUS')
    current=settings()['RELEASE']
    if not old or old=='initial':
        raise SystemExit('No prior release')
    backup()
    try:
        verify(old)
    except subprocess.CalledProcessError:
        verify(current)
        raise
    set_env(PREVIOUS=current,RELEASE=old,REJECTED=current)


def main(action):
    if os.getuid()!=0:
        raise SystemExit('Run with sudo')
    os.chdir(ROOT)
    with open('operation.lock','w') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        if action=='install':
            configure()
            update(install=True)
            if confirm('Configure a Telegram proxy now?'):
                try:
                    proxy()
                except SystemExit as error:
                    print(error)
                    print('Retry with sudo zhivar proxy && sudo zhivar telegram')
                    return
            if confirm('Link Telegram now?'):
                try:
                    telegram()
                except subprocess.CalledProcessError:
                    print('Telegram setup did not finish. Retry with sudo zhivar telegram')
        elif action=='update':
            update()
        elif action=='retry':
            set_env(REJECTED='')
            update()
        elif action=='proxy-test':
            check_proxy()
        elif action=='proxy':
            proxy()
        elif action=='telegram':
            telegram()
        elif action=='backup':
            backup()
        elif action=='rollback':
            rollback()
        elif action=='restart':
            compose('restart')
        elif action=='status':
            compose('ps')
            if Path('upstream.txt').exists():
                print('HTTPS proxy upstream:',Path('upstream.txt').read_text().strip())
        elif action in ('pause','resume'):
            run('systemctl','disable' if action=='pause' else 'enable','--now','zhivar-update.timer')
        else:
            print('status | update | retry | pause | resume | backup | rollback | restart | telegram | proxy | proxy-test')


if __name__=='__main__':
    main(sys.argv[1] if len(sys.argv)>1 else 'status')
