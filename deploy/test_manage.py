import os
import io
import hashlib
from pathlib import Path
from unittest.mock import patch
import tempfile
import unittest
import subprocess
import sqlite3
import tarfile
import manage
from proxy import config


class Installer(unittest.TestCase):
    def setUp(self):
        old=Path.cwd()
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.addCleanup(os.chdir,old)
        self.addCleanup(setattr,manage,'ROOT',manage.ROOT)
        os.chdir(temp.name)
        manage.ROOT=Path.cwd()
        with patch('builtins.input',return_value='example.test'),patch('getpass.getpass',return_value='test-only-password'),patch('os.chown'):
            manage.configure()

    def test_menu_requires_confirmation(self):
        for key in ('5','6'):
            with patch('builtins.input',side_effect=[key,'','q']),patch.object(manage,'main') as action:
                manage.menu()
                action.assert_not_called()

    def test_menu_actions_and_recovery(self):
        with patch('builtins.input',side_effect=['1','','3','1','y','','0']),patch.object(manage,'main',side_effect=[SystemExit('unavailable'),None]) as action:
            manage.menu()
            self.assertEqual([call.args for call in action.call_args_list],[('summary',),('pause',)])

    def test_terminal_width_and_plain_output(self):
        for width in (38,80):
            output=io.StringIO()
            with patch('sys.stdout',output),patch('shutil.get_terminal_size',return_value=os.terminal_size((width,24))):
                manage.menu_header('example.test')
            self.assertNotIn('\x1b',output.getvalue())
            self.assertIn('Link Telegram',output.getvalue())
            self.assertTrue(all(len(line)<=width for line in output.getvalue().splitlines()))

    def test_progress_output(self):
        out,err=io.StringIO(),io.StringIO()
        with patch('sys.stdout',out),patch('sys.stderr',err),patch.object(out,'isatty',return_value=True),patch.dict(os.environ,NO_COLOR='1',ZHIVAR_VERBOSE='0'):
            manage.run('echo','noisy output',label='Test job')
            with self.assertRaises(subprocess.CalledProcessError):
                manage.run('sh','-c','echo "failure detail" >&2; exit 2',label='Failed job')
        self.assertIn('✓  Test job',out.getvalue())
        self.assertNotIn('noisy output',out.getvalue())
        self.assertIn('failure detail',err.getvalue())
        self.assertNotIn('✓  Failed job',out.getvalue())
        self.assertNotIn('\x1b',out.getvalue())

    def test_bad_release(self):
        manage.set_env(RELEASE='stable')
        with patch.object(manage,'run',return_value='a'*40), patch.object(manage,'verify',side_effect=[subprocess.CalledProcessError(1,'verify'),None]) as check:
            with self.assertRaises(subprocess.CalledProcessError):
                manage.update()
            self.assertEqual(check.call_args_list[-1].args,('stable',))
            self.assertEqual(manage.settings()['RELEASE'],'stable')
            self.assertEqual(manage.settings()['REJECTED'],check.call_args_list[0].args[0])
            manage.update()
            self.assertEqual(check.call_count,2)

    def test_run_output(self):
        self.assertIsNone(manage.run("echo","quiet",stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        self.assertEqual(manage.run("echo","ok",capture=True),"ok\n")

    def test_github_integrity(self):
        image = 'node:24-bookworm-slim'
        with patch.object(manage.os,'uname') as uname, patch.object(manage,'urlopen') as fetch, patch.object(manage,'run') as command, patch.dict(manage.ARCHIVES,{image:(2,hashlib.sha256(b'ab').hexdigest())}):
            uname.return_value.machine='x86_64'
            fetch.side_effect=[io.BytesIO(x) for x in (b'a',b'c',b'a',b'b')]
            self.assertFalse(manage.github_image(image))
            command.assert_not_called()
            self.assertTrue(manage.github_image(image))
            self.assertEqual(command.call_args_list[0].args[:2],('docker','load'))

    @patch.object(manage,'github_image',return_value=False)
    def test_registry_fallback(self,github):
        failed=subprocess.CalledProcessError(1,'docker')
        with patch.object(manage,'run',side_effect=[failed]*4+[None]) as run:
            self.assertEqual(manage.resolve_image('node:24-bookworm-slim'),
                             'mirror.gcr.io/library/node:24-bookworm-slim')
            self.assertEqual(run.call_args.args[:2],('docker','pull'))
        with patch.object(manage,'run',side_effect=failed):
            with self.assertRaises(SystemExit):
                manage.resolve_image('python:3.12-slim')

    def test_snapshot(self):
        db=sqlite3.connect('data/money/Money.sqlite3')
        db.execute('create table amounts (n integer)')
        db.execute('insert into amounts values (42)')
        db.commit()
        db.close()
        Path('data/storage/telegram.session').touch()
        manage.backup()
        with tarfile.open(next(Path('backups').glob('*.tar.gz'))) as f:
            self.assertFalse(any('session' in p for p in f.getnames()))
            blob=f.extractfile('./money/Money.sqlite3').read()
            con=sqlite3.connect(':memory:')
            con.deserialize(blob)
            self.assertEqual(con.execute('select * from amounts').fetchone()[0],42)
            con.close()

    def test_xhttp(self):
        link=('vless://00000000-0000-4000-8000-000000000000@example.test:443?security=reality'
              '&type=xhttp&path=%2Fa%3Fb%3D1&mode=packet-up&sni=example.org&fp=chrome&pbk='+'A'*43+
              '&sid=ab12&spx=%2Ftest&host=test.example&extra=%7B%22xPaddingBytes%22%3A%22100-500%22%7D')
        stream=config(link)['outbounds'][0]['streamSettings']
        self.assertEqual(stream['realitySettings']['shortId'],'ab12')
        self.assertEqual(stream['realitySettings']['spiderX'],'/test')
        self.assertEqual(stream['xhttpSettings'],dict(mode='packet-up',path='/a?b=1',host='test.example',extra={'xPaddingBytes':'100-500'}))
        for bad in (link.replace('packet-up','wrong'),link.replace('ab12','bbb'),link+'&allowInsecure=1'):
            with self.assertRaises(ValueError):
                config(bad)
        Path('tunnel.json').write_text('previous')
        original=manage.settings()
        with patch('getpass.getpass',return_value=link),patch('os.chown'),patch.object(manage,'xray_image',return_value='test'),patch.object(manage,'run'),patch('subprocess.run'),patch.object(manage,'check_proxy',side_effect=SystemExit('failed')):
            with self.assertRaises(SystemExit):
                manage.proxy()
        self.assertEqual(manage.settings(),original)
        self.assertEqual(Path('tunnel.json').read_text(),'previous')
        self.assertFalse(Path('candidate.json').exists())

    def test_install_proxy_input(self):
        with patch('os.getuid',return_value=0),patch.object(manage,'update'),patch('builtins.input',side_effect=['unknown',' y ','yes']),patch('getpass.getpass',return_value='') as secret,patch.object(manage,'telegram') as login:
            manage.main('install')
            secret.assert_called_once()
            login.assert_not_called()

    def test_no_silent_direct_login(self):
        with patch('builtins.input',return_value=''),patch.object(manage,'compose') as compose:
            manage.telegram()
            compose.assert_not_called()

    def test_proxy_precedes_token(self):
        manage.set_env(SOCKS_HOST='tunnel')
        with patch.object(manage,'compose',side_effect=subprocess.CalledProcessError(1,'probe')) as compose:
            with self.assertRaises(SystemExit):
                manage.telegram()
            self.assertEqual(compose.call_count,1)
            self.assertEqual(compose.call_args.args[0],'exec')

    def test_proxy(self):
        link='vless://00000000-0000-4000-8000-000000000000@example.test:443?security=tls&type=ws&path=%2Fa'
        self.assertEqual(config(link)['outbounds'][0]['transport']['path'],'/a')
        with self.assertRaises(ValueError):
            config(link.replace('ws','unknown'))


if __name__=='__main__':
    unittest.main()
