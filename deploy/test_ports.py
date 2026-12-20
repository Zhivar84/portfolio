import socket
import unittest
from unittest.mock import patch

import ports


class PortTests(unittest.TestCase):
    def test_listener_is_not_interrupted(self):
        with socket.socket() as listener:
            listener.bind(('127.0.0.1',0))
            listener.listen()
            p=listener.getsockname()[1]
            self.assertFalse(ports.free(p,local=True))
            other={(80,'tcp'),(18080,'tcp')}
            selected,udp=ports.plan(set(),other,p)
            self.assertNotEqual(selected,p)
            self.assertNotEqual(selected,18080)
            with socket.create_connection(('127.0.0.1',p),timeout=1):
                pass

    @patch('ports.free',return_value=True)
    def test_reuse_and_udp(self,free):
        self.assertEqual(ports.plan(set(),set()),(None,True))
        self.assertEqual(ports.plan(set(),{(443,'udp')}),(None,False))
        self.assertEqual(ports.plan(set(),{(443,'tcp')}),(18080,False))
        free.return_value=False
        self.assertEqual(ports.plan({(80,'tcp'),(443,'tcp')},set()),(None,False))
        self.assertEqual(ports.plan({(18085,'tcp')},set(),18085),(18085,False))
        with self.assertRaises(SystemExit):
            ports.plan(set(),set())
