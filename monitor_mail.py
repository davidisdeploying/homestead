"""Isolated Gmail send-only OAuth transport. This module never reads mailbox data.

No automatic send retry: Message-ID helps audit correlation; Gmail does not promise
idempotency. Treat AmbiguousSendError as requiring reconciliation before retry.
The opaque auth mapping contains secrets and must never be logged or serialized.
"""
import base64
import hashlib
import hmac
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import socket
import tempfile
import time
from email.message import EmailMessage
from email.policy import SMTP
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib import error, parse, request

GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send'
TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
AUTHORIZE_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
SEND_ENDPOINT = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send'
MAX_BODY_BYTES = 32768
MAX_RESPONSE_BYTES = 65536


class _NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # OAuth secrets and Bearer headers must never follow a redirect.
        return None


def _open_url(req, timeout=30):
    return request.build_opener(_NoRedirect()).open(req, timeout=timeout)


class MailError(Exception):
    """Bounded, secret-free diagnostic suitable for an outbox receipt."""


class ConfigurationError(MailError):
    pass


class PermanentMailError(MailError):
    pass


class TransientMailError(MailError):
    pass


class AmbiguousSendError(MailError):
    """Delivery unknown; do not automatically retry."""


def _exact_scope(value):
    return isinstance(value, str) and value.split() == [GMAIL_SEND_SCOPE]


def _read_json(path):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError, TypeError):
        raise ConfigurationError('Cannot read private authorization configuration') from None


def _client(path):
    document = _read_json(path)
    client = document.get('installed') if isinstance(document, dict) else None
    if not isinstance(client, dict) or not all(isinstance(client.get(key), str) and client[key]
                                              for key in ('client_id', 'client_secret')):
        raise ConfigurationError('An installed-app OAuth client is required')
    return client


def _write_private_json(path, value):
    destination = Path(path)
    temporary = None
    try:
        if destination.is_symlink() or destination.parent.is_symlink():
            raise ConfigurationError('Authorization storage must not be a symlink')
        destination.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        os.chmod(destination.parent, 0o700)
        descriptor, temporary = tempfile.mkstemp(prefix='.send-token-', dir=destination.parent)
        with os.fdopen(descriptor, 'w', encoding='utf-8') as handle:
            os.fchmod(handle.fileno(), 0o600)
            json.dump(value, handle, separators=(',', ':'))
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, destination)
        temporary = None
        directory_fd = os.open(destination.parent, os.O_RDONLY)
        try:
            os.fsync(directory_fd)
        finally:
            os.close(directory_fd)
    except ConfigurationError:
        raise
    except (OSError, ValueError, TypeError):
        raise ConfigurationError('Cannot persist private authorization') from None
    finally:
        if temporary is not None:
            try:
                Path(temporary).unlink(missing_ok=True)
            except OSError:
                pass


def _http_json(url, payload, *, bearer=None, sending=False):
    if sending and url != SEND_ENDPOINT:
        raise ConfigurationError('Send transport endpoint refused')
    if not sending and url != TOKEN_ENDPOINT:
        raise ConfigurationError('Authorization endpoint refused')
    encoded = (json.dumps(payload, separators=(',', ':')).encode('utf-8') if sending
               else parse.urlencode(payload).encode('ascii'))
    headers = {'Content-Type': 'application/json' if sending else 'application/x-www-form-urlencoded'}
    if bearer:
        headers['Authorization'] = 'Bearer ' + bearer
    req = request.Request(url, data=encoded, headers=headers, method='POST')
    try:
        with _open_url(req, timeout=30) as response:
            content = response.read(MAX_RESPONSE_BYTES + 1)
            if len(content) > MAX_RESPONSE_BYTES:
                raise ValueError('oversize')
            result = json.loads(content.decode('utf-8'))
            if not isinstance(result, dict):
                raise ValueError('not object')
            return result
    except error.HTTPError as exc:
        # Never echo a provider response: it may contain request data or secrets.
        code = exc.code
        exc.close()
        kind = TransientMailError if code == 429 or code >= 500 else PermanentMailError
        raise kind(('Send' if sending else 'Authorization') + f' HTTP {code}') from None
    except (error.URLError, TimeoutError, socket.timeout, ConnectionError, OSError, http.client.HTTPException):
        if sending:
            raise AmbiguousSendError('Delivery unknown after transport failure; no automatic retry') from None
        raise TransientMailError('Authorization transport unavailable') from None
    except (ValueError, UnicodeError):
        if sending:
            raise AmbiguousSendError('Delivery unknown after invalid send response; no automatic retry') from None
        raise PermanentMailError('Invalid authorization response') from None


def _token_document(response, *, previous=None):
    previous = previous or {}
    scope = response.get('scope', previous.get('scope'))
    if not _exact_scope(scope):
        raise ConfigurationError('Authorization must grant exactly gmail.send')
    access = response.get('access_token')
    refresh = response.get('refresh_token') or previous.get('refresh_token')
    token_type = response.get('token_type', 'Bearer')
    if not isinstance(access, str) or not access or not isinstance(refresh, str) or not refresh:
        raise ConfigurationError('Send authorization requires access and offline refresh tokens')
    if str(token_type).lower() != 'bearer':
        raise ConfigurationError('Unsupported authorization token type')
    try:
        lifetime = int(response.get('expires_in', 3600))
        if not 0 < lifetime <= 86400:
            raise ValueError()
    except (ValueError, TypeError, OverflowError):
        raise ConfigurationError('Invalid authorization token lifetime') from None
    return {'scope': GMAIL_SEND_SCOPE, 'access_token': access, 'refresh_token': refresh,
            'token_type': 'Bearer', 'expires_at': time.time() + lifetime}


def load_auth(credentials_path, token_path):
    """Return opaque send-only auth; refresh atomically if expiry is within 60s."""
    client = _client(credentials_path)
    token = _read_json(token_path)
    if not isinstance(token, dict) or not _exact_scope(token.get('scope')):
        raise ConfigurationError('Authorization must grant exactly gmail.send')
    if not all(isinstance(token.get(key), str) and token[key] for key in ('access_token', 'refresh_token')):
        raise ConfigurationError('Send authorization requires access and offline refresh tokens')
    try:
        expires_at = float(token.get('expires_at', 0))
    except (ValueError, TypeError, OverflowError):
        raise ConfigurationError('Invalid authorization token expiry') from None
    if not (0 < expires_at < float('inf')):
        raise ConfigurationError('Invalid authorization token expiry')
    if expires_at <= time.time() + 60:
        response = _http_json(TOKEN_ENDPOINT, {
            'grant_type': 'refresh_token', 'refresh_token': token['refresh_token'],
            'client_id': client['client_id'], 'client_secret': client['client_secret'],
        })
        token = _token_document(response, previous=token)
        _write_private_json(token_path, token)
    # Keep token paths out of returned auth; refreshing is load_auth's job.
    return {'access_token': token['access_token'], 'scope': GMAIL_SEND_SCOPE}


def _pkce_pair():
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode('ascii')).digest()).rstrip(b'=').decode('ascii')
    return verifier, challenge


def _valid_state(expected, received):
    return (isinstance(received, str) and bool(received) and received.isascii()
            and hmac.compare_digest(expected, received))


def authorize(credentials_path, token_path, port=8878, timeout_seconds=900):
    """Serve local /start; user handles browser login/consent. Never prints secrets.

    Open http://127.0.0.1:<port>/start after AUTH_READY. The OAuth URL, state and
    authorization code remain inside the redirect/browser handshake. Return booleans.
    """
    client = _client(credentials_path)
    if Path(token_path).exists():
        existing = _read_json(token_path)
        if not isinstance(existing, dict) or not _exact_scope(existing.get('scope')):
            raise ConfigurationError('Refusing to replace a token outside the send-only boundary')
    if (not isinstance(port, int) or not 0 <= port <= 65535
            or not isinstance(timeout_seconds, (int, float))
            or not 0 < timeout_seconds < float('inf')):
        raise ConfigurationError('Invalid local authorization listener settings')
    verifier, challenge = _pkce_pair()
    state = secrets.token_urlsafe(32)
    result = {'complete': False}
    redirect_uri = None

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def reply(self, code, text):
            payload = text.encode('utf-8')
            self.send_response(code)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.send_header('Content-Length', str(len(payload)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.end_headers()
            self.wfile.write(payload)

        def do_GET(self):
            parsed = parse.urlsplit(self.path)
            if parsed.path == '/start':
                params = {'client_id': client['client_id'], 'redirect_uri': redirect_uri,
                          'response_type': 'code', 'scope': GMAIL_SEND_SCOPE,
                          'access_type': 'offline', 'prompt': 'consent',
                          'include_granted_scopes': 'false', 'state': state,
                          'code_challenge': challenge, 'code_challenge_method': 'S256'}
                self.send_response(302)
                self.send_header('Location', AUTHORIZE_ENDPOINT + '?' + parse.urlencode(params))
                self.send_header('Cache-Control', 'no-store')
                self.send_header('Referrer-Policy', 'no-referrer')
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
            if parsed.path != '/oauth2callback':
                self.reply(404, 'Not found')
                return
            query = parse.parse_qs(parsed.query)
            states, codes = query.get('state', []), query.get('code', [])
            if len(states) != 1 or not _valid_state(state, states[0]):
                self.reply(400, 'Authorization state was rejected; return to the local start page.')
                return
            if len(codes) != 1 or not codes[0] or len(codes[0]) > 4096 or 'error' in query:
                self.reply(400, 'Authorization was not completed; return to the local start page.')
                return
            try:
                response = _http_json(TOKEN_ENDPOINT, {
                    'client_id': client['client_id'], 'client_secret': client['client_secret'],
                    'code': codes[0], 'code_verifier': verifier,
                    'grant_type': 'authorization_code', 'redirect_uri': redirect_uri,
                })
                token = _token_document(response)
                _write_private_json(token_path, token)
            except MailError:
                self.reply(400, 'Send authorization could not be validated. Return to the local start page.')
                return
            result['complete'] = True
            self.reply(200, 'Homestead email notifications are authorized. You may close this tab.')

    try:
        server = HTTPServer(('127.0.0.1', port), Handler)
    except OSError:
        raise ConfigurationError('Cannot open the local authorization listener') from None
    redirect_uri = f'http://127.0.0.1:{server.server_port}/oauth2callback'
    deadline = time.monotonic() + timeout_seconds
    print(f'AUTH_READY port={server.server_port}', flush=True)
    try:
        while not result['complete']:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise PermanentMailError('Local authorization timed out')
            server.timeout = min(1, remaining)
            server.handle_request()
    finally:
        server.server_close()
    return {'ok': True, 'authorized': True, 'refresh_token_present': True}


_ADDRESS = re.compile(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}\Z")
_MESSAGE_ID = re.compile(r'<[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+>\Z')


def _address(value):
    if not isinstance(value, str) or len(value) > 254 or not _ADDRESS.fullmatch(value):
        raise ConfigurationError('Recipient must be a plain email address')
    local, domain = value.rsplit('@', 1)
    if (local.startswith('.') or local.endswith('.') or '..' in local or '..' in domain
            or len(local) > 64
            or any(not re.fullmatch(r'[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?', label)
                   for label in domain.split('.'))):
        raise ConfigurationError('Recipient must be a plain email address')
    return value.casefold()


def send_notification(auth, recipient, subject, body, message_id, allowed_recipients):
    """Send exactly once, returning Gmail receipt ID. No mailbox reads or retry."""
    if not isinstance(auth, dict) or not _exact_scope(auth.get('scope')):
        raise ConfigurationError('Authorization must grant exactly gmail.send')
    bearer = auth.get('access_token')
    if not isinstance(bearer, str) or not bearer or any(ord(c) < 33 or ord(c) > 126 for c in bearer):
        raise ConfigurationError('Invalid send authorization')
    recipient = _address(recipient)
    if isinstance(allowed_recipients, (str, bytes)) or not allowed_recipients:
        raise ConfigurationError('An explicit recipient allowlist is required')
    try:
        permitted = {_address(value) for value in allowed_recipients}
    except TypeError:
        raise ConfigurationError('An explicit recipient allowlist is required') from None
    if recipient not in permitted:
        raise ConfigurationError('Recipient is not approved for notifications')
    if not isinstance(subject, str) or not subject or len(subject) > 200 or any(ord(c) < 32 or ord(c) == 127 for c in subject):
        raise ConfigurationError('Invalid notification subject')
    if not isinstance(body, str) or '\x00' in body or len(body.encode('utf-8')) > MAX_BODY_BYTES:
        raise ConfigurationError('Notification body exceeds the permitted format or size')
    if not isinstance(message_id, str) or len(message_id) > 200 or not _MESSAGE_ID.fullmatch(message_id):
        raise ConfigurationError('Invalid notification Message-ID')
    message = EmailMessage(policy=SMTP)
    message['To'] = recipient
    message['Subject'] = subject
    message['Message-ID'] = message_id
    message.set_content(body)
    raw = base64.urlsafe_b64encode(message.as_bytes()).decode('ascii')
    response = _http_json(SEND_ENDPOINT, {'raw': raw}, bearer=bearer, sending=True)
    receipt = response.get('id')
    if not isinstance(receipt, str) or not receipt or len(receipt) > 256 or not re.fullmatch('[A-Za-z0-9_-]+', receipt):
        raise AmbiguousSendError('Delivery unknown: send response has no valid receipt; no automatic retry')
    return receipt
