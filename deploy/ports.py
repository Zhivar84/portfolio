"""Plan published ports without stopping or reconfiguring another listener."""
import json
import socket
import subprocess
from pathlib import Path


def bindings(root):
    # Docker can publish via NAT even when the kernel has no listening socket.
    ids=subprocess.check_output(['docker','ps','-q'],text=True).split()
    ours,other=set(),set()
    for cid in ids:
        info=json.loads(subprocess.check_output(['docker','inspect',cid],text=True))[0]
        labels=info['Config'].get('Labels') or {}
        here=(labels.get('com.docker.compose.project')=='zhivar'
              and labels.get('com.docker.compose.service')=='web'
              and labels.get('com.docker.compose.project.working_dir')==str(root))
        for key,entries in (info['NetworkSettings'].get('Ports') or {}).items():
            for e in entries or []:
                (ours if here else other).add((int(e['HostPort']),key.split('/')[1]))
    return ours,other


def free(port,proto='tcp',local=False):
    for family,addr in [(socket.AF_INET,'127.0.0.1' if local else '0.0.0.0'),(socket.AF_INET6,'::')]:
        if family==socket.AF_INET6 and (local or not socket.has_ipv6):
            continue
        try:
            with socket.socket(family,socket.SOCK_DGRAM if proto=='udp' else socket.SOCK_STREAM) as s:
                s.bind((addr,port))
        except OSError as err:
            if family==socket.AF_INET6 and err.errno in (97,99):
                continue
            return False
    return True


def plan(ours,other,previous=None):
    def available(port,proto='tcp',local=False):
        pair=port,proto
        return pair not in other and (pair in ours or free(port,proto,local))
    if not previous and available(80) and available(443):
        return None,available(443,'udp')
    for p in ([previous] if previous else [])+list(range(18080,18180)):
        if available(p,'tcp',True):
            return p,False
    raise SystemExit('No unused local port in 18080–18179. No services stopped.')


def configure_ports(root,domain,write):
    hint=Path('upstream.txt')
    previous=int(hint.read_text().strip().split(':')[-1]) if hint.exists() else None
    private,udp=plan(*bindings(root),previous)
    if private:
        addr=f'127.0.0.1:{private}'
        write('upstream.txt',addr+'\n')
        write('existing-proxy.caddy',Path('Caddyfile').read_text().replace('{$DOMAIN}',domain).replace('portfolio:3824',addr))
        write('existing-proxy.nginx',f'''# Inside the HTTPS server block for {domain}
location / {{
    client_max_body_size 24m;
    proxy_read_timeout 60m;
    proxy_buffering off;
    proxy_pass http://{addr};
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
}}
# For each HTTPS subdomain use the matching return directive:
# planner.{domain}  return 302 https://{domain}/apps/planner/;
# money.{domain}    return 302 https://{domain}/apps/money/;
# storage.{domain}  return 302 https://{domain}/apps/storage/;
''')
        write('internal.caddy', '''http://:80 {
    reverse_proxy portfolio:3824
}
''')
        web={'ports':[addr+':80'],'volumes':['./internal.caddy:/etc/caddy/Caddyfile:ro']}
        print('        Existing ports left untouched. Route HTTPS through your current proxy to',addr)
    else:
        web={'ports':['80:80','443:443']+(['443:443/udp'] if udp else [])}
        print('        Caddy HTTPS enabled.' if udp else '        UDP 443 occupied. Using TCP HTTPS only.')
    write('compose.override.yml',json.dumps({'services':{'web':web}})+'\n')
