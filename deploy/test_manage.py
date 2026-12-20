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

    def test_proxy(self):
        link='vless://00000000-0000-4000-8000-000000000000@example.test:443?security=tls&type=ws&path=%2Fa'
        self.assertEqual(config(link)['outbounds'][0]['transport']['path'],'/a')
        with self.assertRaises(ValueError):
            config(link.replace('ws','unknown'))


if __name__=='__main__':
    unittest.main()
