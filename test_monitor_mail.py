"""Meaningful isolated tests: no Google calls, credentials or email sends."""
import base64
import contextlib
import email
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch
from urllib import error, parse

import monitor_mail as mail


class FakeResponse:
    def __init__(self, payload):
        self.payload = json.dumps(payload).encode()
    def __enter__(self):
        return self
    def __exit__(self, *args):
        pass
    def read(self, _limit):
        return self.payload


class MailTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.client = self.root / 'client.json'
        self.token = self.root / 'private' / 'token.json'
        self.client.write_text(json.dumps({'installed': {'client_id': 'FAKE-CLIENT',
                                                        'client_secret': 'FAKE-SECRET'}}))
        self.auth = {'scope': mail.GMAIL_SEND_SCOPE, 'access_token': 'FAKE-ACCESS'}
        self.args = (self.auth, 'test@example.com', 'Property status changed',
                     'Source reports pending. Review the listing.',
                     '<event-123@homestead.local>', ['test@example.com'])

    def write_token(self, **updates):
        data = {'scope': mail.GMAIL_SEND_SCOPE, 'access_token': 'OLD-ACCESS',
                'refresh_token': 'FAKE-REFRESH', 'expires_at': time.time() + 3600}
        data.update(updates)
        self.token.parent.mkdir(exist_ok=True)
        self.token.write_text(json.dumps(data))
        return data

    def test_exact_send_method_endpoint_headers_and_mime(self):
        with patch.object(mail, '_open_url', return_value=FakeResponse({'id': 'GMAIL123'})) as transport:
            self.assertEqual(mail.send_notification(*self.args), 'GMAIL123')
        transport.assert_called_once()
        req = transport.call_args.args[0]
        self.assertEqual(req.full_url, mail.SEND_ENDPOINT)
        self.assertEqual(req.get_method(), 'POST')
        self.assertEqual(req.get_header('Authorization'), 'Bearer FAKE-ACCESS')
        payload = json.loads(req.data)
        message = email.message_from_bytes(base64.urlsafe_b64decode(payload['raw']))
        self.assertEqual(message['To'], 'test@example.com')
        self.assertEqual(message['Message-ID'], '<event-123@homestead.local>')
        self.assertIsNone(message['Bcc'])
        self.assertIsNone(message['From'])

    def test_reject_readonly_or_broader_scopes_before_network(self):
        for scope in ('https://www.googleapis.com/auth/gmail.readonly',
                      mail.GMAIL_SEND_SCOPE + ' https://www.googleapis.com/auth/gmail.readonly',
                      'https://mail.google.com/', None):
            with self.subTest(scope=scope), patch.object(mail, '_open_url') as transport:
                args = ({'scope': scope, 'access_token': 'FAKE'},) + self.args[1:]
                with self.assertRaises(mail.ConfigurationError):
                    mail.send_notification(*args)
                self.write_token(scope=scope)
                with self.assertRaises(mail.ConfigurationError):
                    mail.load_auth(self.client, self.token)
                transport.assert_not_called()

    def test_allowlist_and_header_injection_and_size(self):
        cases = [
            {'recipient': 'other@example.com'},
            {'recipient': 'test@example.com\r\nBcc: other@example.com'},
            {'recipient': 'Display <test@example.com>'},
            {'subject': 'Update\nBcc: other@example.com'},
            {'message_id': '<x@a>\r\nBcc: other@example.com'},
            {'allowed': []}, {'allowed': 'test@example.com'},
            {'body': 'x' * (mail.MAX_BODY_BYTES + 1)},
        ]
        for case in cases:
            with self.subTest(case=list(case)), patch.object(mail, '_open_url') as transport:
                values = dict(recipient=self.args[1], subject=self.args[2], body=self.args[3],
                              message_id=self.args[4], allowed=self.args[5])
                values.update(case)
                with self.assertRaises(mail.ConfigurationError):
                    mail.send_notification(self.auth, values['recipient'], values['subject'],
                                           values['body'], values['message_id'], values['allowed'])
                transport.assert_not_called()

    def test_http_errors_are_classified_without_provider_detail_or_retry(self):
        for code, expected in ((400, mail.PermanentMailError), (401, mail.PermanentMailError),
                               (429, mail.TransientMailError), (500, mail.TransientMailError)):
            exc = error.HTTPError(mail.SEND_ENDPOINT, code, 'FAKE-SECRET', {}, io.BytesIO(b'FAKE-ACCESS'))
            with self.subTest(code=code), patch.object(mail, '_open_url', side_effect=exc) as transport:
                with self.assertRaises(expected) as caught:
                    mail.send_notification(*self.args)
                self.assertNotIn('FAKE-', str(caught.exception))
                transport.assert_called_once()

    def test_ambiguous_send_does_not_retry_or_leak(self):
        for failure in (TimeoutError('FAKE-SECRET'), error.URLError('FAKE-ACCESS')):
            with patch.object(mail, '_open_url', side_effect=failure) as transport:
                with self.assertRaises(mail.AmbiguousSendError) as caught:
                    mail.send_notification(*self.args)
                self.assertNotIn('FAKE-', str(caught.exception))
                transport.assert_called_once()
        with patch.object(mail, '_open_url', return_value=FakeResponse({})) as transport:
            with self.assertRaises(mail.AmbiguousSendError):
                mail.send_notification(*self.args)
            transport.assert_called_once()

    def test_refresh_is_atomic_private_and_preserves_refresh_token(self):
        self.write_token(expires_at=time.time() - 1)
        original_replace = os.replace
        with patch.object(mail, '_open_url', return_value=FakeResponse({
                'access_token': 'NEW-ACCESS', 'expires_in': 3600, 'token_type': 'Bearer'})) as transport, \
             patch.object(mail.os, 'replace', wraps=original_replace) as replace:
            auth = mail.load_auth(self.client, self.token)
        self.assertEqual(auth['access_token'], 'NEW-ACCESS')
        token = json.loads(self.token.read_text())
        self.assertEqual(token['refresh_token'], 'FAKE-REFRESH')
        self.assertEqual(token['scope'], mail.GMAIL_SEND_SCOPE)
        self.assertEqual(self.token.stat().st_mode & 0o777, 0o600)
        self.assertEqual(self.token.parent.stat().st_mode & 0o777, 0o700)
        replace.assert_called_once()
        self.assertEqual(list(self.token.parent.glob('.send-token-*')), [])
        req = transport.call_args.args[0]
        self.assertEqual(req.full_url, mail.TOKEN_ENDPOINT)
        self.assertEqual(parse.parse_qs(req.data.decode())['grant_type'], ['refresh_token'])

    def test_failed_refresh_never_replaces_existing_token(self):
        self.write_token(expires_at=time.time() - 1)
        original = self.token.read_bytes()
        with patch.object(mail, '_open_url', return_value=FakeResponse({
                'access_token': 'NEW-ACCESS', 'scope': 'https://mail.google.com/'})):
            with self.assertRaises(mail.ConfigurationError):
                mail.load_auth(self.client, self.token)
        self.assertEqual(self.token.read_bytes(), original)
        with patch.object(mail, '_open_url', return_value=FakeResponse({'access_token': 'NEW'})), \
             patch.object(mail.os, 'replace', side_effect=OSError('FAKE-SECRET')):
            with self.assertRaises(mail.ConfigurationError) as caught:
                mail.load_auth(self.client, self.token)
        self.assertNotIn('FAKE-', str(caught.exception))
        self.assertEqual(self.token.read_bytes(), original)
        self.assertEqual(list(self.token.parent.glob('.send-token-*')), [])

    def test_new_token_requires_exact_scope_and_offline_refresh(self):
        for response in ({'access_token': 'A'},
                         {'access_token': 'A', 'scope': mail.GMAIL_SEND_SCOPE},
                         {'access_token': 'A', 'refresh_token': 'R', 'scope': 'https://mail.google.com/'}):
            with self.assertRaises(mail.ConfigurationError):
                mail._token_document(response)

    def test_pkce_and_state(self):
        verifier, challenge = mail._pkce_pair()
        self.assertGreaterEqual(len(verifier), 43)
        self.assertLessEqual(len(verifier), 128)
        expected = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
        self.assertEqual(challenge, expected)
        self.assertTrue(mail._valid_state('expected', 'expected'))
        for value in ('wrong', '', None, 'é'):
            self.assertFalse(mail._valid_state('expected', value))

    def test_authorize_mock_handshake_state_pkce_no_secret_output(self):
        requests = []
        headers = []
        class FakeServer:
            def __init__(self, address, handler):
                self.server_port = 8878
                self.handler = handler
                self.step = 0
                self.closed = False
                requests.append(address)
            def handle_request(self):
                handler = object.__new__(self.handler)
                handler.wfile = io.BytesIO()
                handler.send_response = lambda code: headers.append(('response', code))
                handler.send_header = lambda key, value: headers.append((key, value))
                handler.end_headers = lambda: None
                if self.step == 0:
                    handler.path = '/start'
                else:
                    location = [value for key, value in headers if key == 'Location'][-1]
                    query = parse.parse_qs(parse.urlsplit(location).query)
                    self.query = query
                    state = query['state'][0] if self.step == 2 else 'WRONG'
                    handler.path = '/oauth2callback?' + parse.urlencode({'state': state, 'code': 'FAKE-CODE'})
                self.step += 1
                handler.do_GET()
            def server_close(self):
                self.closed = True
        stdout = io.StringIO()
        response = {'access_token': 'FAKE-ACCESS', 'refresh_token': 'FAKE-REFRESH',
                    'scope': mail.GMAIL_SEND_SCOPE, 'expires_in': 3600}
        with patch.object(mail, 'HTTPServer', FakeServer), \
             patch.object(mail, '_open_url', return_value=FakeResponse(response)) as transport, \
             contextlib.redirect_stdout(stdout):
            result = mail.authorize(self.client, self.token)
        self.assertEqual(requests, [('127.0.0.1', 8878)])
        self.assertEqual(stdout.getvalue(), 'AUTH_READY port=8878\n')
        self.assertEqual(result, {'ok': True, 'authorized': True, 'refresh_token_present': True})
        transport.assert_called_once()  # Invalid state was rejected without token exchange.
        oauth = parse.parse_qs(parse.urlsplit([value for key, value in headers if key == 'Location'][-1]).query)
        self.assertEqual(oauth['scope'], [mail.GMAIL_SEND_SCOPE])
        self.assertEqual(oauth['include_granted_scopes'], ['false'])
        self.assertEqual(oauth['code_challenge_method'], ['S256'])
        post = parse.parse_qs(transport.call_args.args[0].data.decode())
        self.assertEqual(post['code'], ['FAKE-CODE'])
        computed = base64.urlsafe_b64encode(hashlib.sha256(post['code_verifier'][0].encode()).digest()).rstrip(b'=').decode()
        self.assertEqual(computed, oauth['code_challenge'][0])
        self.assertEqual(json.loads(self.token.read_text())['scope'], mail.GMAIL_SEND_SCOPE)

    def test_authorize_refuses_to_overwrite_reader_token(self):
        self.write_token(scope='https://www.googleapis.com/auth/gmail.readonly')
        original = self.token.read_bytes()
        with patch.object(mail, 'HTTPServer') as listener, patch.object(mail, '_open_url') as transport:
            with self.assertRaises(mail.ConfigurationError):
                mail.authorize(self.client, self.token)
            listener.assert_not_called()
            transport.assert_not_called()
        self.assertEqual(self.token.read_bytes(), original)

    def test_transport_refuses_redirects(self):
        req = mail.request.Request(mail.SEND_ENDPOINT, data=b'{}', method='POST')
        self.assertIsNone(mail._NoRedirect().redirect_request(
            req, None, 302, 'moved', {}, 'https://other.example'))

    def test_non_send_endpoint_refused(self):
        with patch.object(mail, '_open_url') as transport:
            with self.assertRaises(mail.ConfigurationError):
                mail._http_json('https://gmail.googleapis.com/gmail/v1/users/me/profile', {},
                                bearer='FAKE', sending=True)
            transport.assert_not_called()


if __name__ == '__main__':
    unittest.main()
