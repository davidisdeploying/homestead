import concurrent.futures
import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path
from http.server import ThreadingHTTPServer

import server


class StateRevisionTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.previous = server.STATE_FILE
        self.previous_root = server.DATA_DIR
        server.DATA_DIR = Path(self.temp.name)
        server.STATE_FILE = Path(self.temp.name) / 'state.json'
        self.http = ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        self.thread = threading.Thread(target=self.http.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.http.shutdown(); self.http.server_close(); self.thread.join()
        server.STATE_FILE = self.previous
        server.DATA_DIR = self.previous_root
        self.temp.cleanup()

    def request(self, method='GET', key='homes', value='draft', etag=None):
        conn = http.client.HTTPConnection('127.0.0.1', self.http.server_port)
        headers = {'Content-Type': 'application/json'}
        if etag is not None: headers['If-Match'] = etag
        body = json.dumps({'key': key, 'value': value}) if method == 'PUT' else None
        conn.request(method, '/api/state?key=' + key, body, headers)
        response = conn.getresponse()
        result = response.status, dict(response.getheaders()), json.loads(response.read())
        conn.close(); return result

    def test_legacy_state_reads_with_revision_and_no_store(self):
        server.write_state({'homes': 'old value', 'other': 'preserve'})
        status, headers, payload = self.request()
        self.assertEqual((status, payload['value'], headers['Cache-Control']), (200, 'old value', 'no-store'))
        status, saved, _ = self.request('PUT', value='new value', etag=headers['ETag'])
        self.assertEqual(status, 200); self.assertNotEqual(saved['ETag'], headers['ETag'])
        self.assertEqual(server.read_state()['other'], 'preserve')

    def test_missing_or_stale_revision_cannot_overwrite(self):
        _, headers, _ = self.request()
        self.assertEqual(self.request('PUT')[0], 428)
        self.assertFalse(server.STATE_FILE.exists())
        self.assertEqual(self.request('PUT', value='first', etag=headers['ETag'])[0], 200)
        self.assertEqual(self.request('PUT', value='stale', etag=headers['ETag'])[0], 409)
        self.assertEqual(server.read_state()['homes'], 'first')

    def test_simultaneous_clients_only_one_wins(self):
        _, headers, _ = self.request()
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(lambda v: self.request('PUT', value=v, etag=headers['ETag'])[0], ['one', 'two']))
        self.assertEqual(sorted(results), [200, 409])
        self.assertIn(server.read_state()['homes'], ['one', 'two'])

    def test_revisions_are_per_key_and_backups_are_private(self):
        _, headers, _ = self.request()
        _, other_headers, _ = self.request(key='other')
        self.request('PUT', key='other', value='independent', etag=other_headers['ETag'])
        self.assertEqual(self.request('PUT', etag=headers['ETag'])[0], 200)
        self.assertEqual(server.STATE_FILE.stat().st_mode & 0o777, 0o600)


if __name__ == '__main__': unittest.main()
