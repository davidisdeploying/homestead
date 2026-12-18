"""Private listing-monitor integration. No crawling and no finance access."""
import fcntl
import hashlib
import json
import os
import sqlite3
import tempfile
import threading
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

from monitor_store import MonitorStore
from monitor_mail import (AmbiguousSendError, ConfigurationError, MailError,
                          PermanentMailError, TransientMailError, load_auth,
                          send_notification)

STATE_KEY = 'homestead:state:v1'
THREAD_LOCK = threading.RLock()
LOCAL = threading.local()
CLIENT = Path(os.environ.get('HOMESTEAD_MONITOR_MAIL_CLIENT', '/data/standby/scalar/secrets/homestead-gmail/client_secret.json'))
TOKEN_PATH = Path(os.environ.get('HOMESTEAD_MONITOR_MAIL_TOKEN', '/data/standby/scalar/secrets/homestead-monitor-mail/token.json'))


def utc_now():
    return datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z')


@contextmanager
def coordination_lock(root):
    """One lock across accepted state writes, reconciliation and outbound handoff."""
    with THREAD_LOCK:
        if getattr(LOCAL, 'held', False):
            yield
            return
        folder = Path(root) / 'monitor'
        folder.mkdir(parents=True, exist_ok=True, mode=0o700)
        os.chmod(folder, 0o700)
        descriptor = os.open(folder / '.coordination.lock', os.O_CREAT | os.O_RDWR, 0o600)
        try:
            fcntl.flock(descriptor, fcntl.LOCK_EX)
            LOCAL.held = True
            yield
        finally:
            LOCAL.held = False
            fcntl.flock(descriptor, fcntl.LOCK_UN)
            os.close(descriptor)


def private_json(path, value):
    path = Path(path); path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(path.parent, 0o700)
    fd, temporary = tempfile.mkstemp(dir=path.parent, suffix='.tmp')
    try:
        with os.fdopen(fd, 'w') as handle:
            os.fchmod(handle.fileno(), 0o600); json.dump(value, handle, indent=2)
            handle.flush(); os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        Path(temporary).unlink(missing_ok=True)


def settings(root):
    try:
        value = json.loads((Path(root) / 'monitor/config.json').read_text())
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError):
        return {}


def _read_only(path):
    conn = sqlite3.connect(Path(path).resolve().as_uri() + '?mode=ro', uri=True)
    conn.row_factory = sqlite3.Row
    return conn


def active_properties(root):
    path = Path(root) / 'state/state.json'
    if not path.exists(): return []
    envelope = json.loads(path.read_text())
    raw = json.loads(envelope[STATE_KEY]) if envelope.get(STATE_KEY) else {}
    props = raw.get('properties', [])
    if not isinstance(props, list): raise ValueError('Invalid active property list')
    return [dict(p) for p in props if isinstance(p, dict) and p.get('id')]


def evidence(root, properties):
    """Read immutable allowlisted facts, never Scout's mutable summary as old evidence."""
    root = Path(root); observations = []; by_listing = {}; feed = {'capture_count': 0, 'email_count': 0}
    listing_path = root / 'listings/listings.sqlite3'
    ids = sorted({str(p['listingId']) for p in properties if p.get('listingId')})
    if listing_path.is_file() and ids:
        conn = _read_only(listing_path)
        try:
            query = ','.join('?' for _ in ids)
            for row in conn.execute('SELECT listing_id,source,external_id,source_url,address,city,state,postal_code FROM listing WHERE listing_id IN ('+query+')', ids):
                by_listing[row['listing_id']] = dict(row)
            for row in conn.execute('SELECT listing_id,sha256,captured_at,fields_json FROM capture WHERE listing_id IN ('+query+') ORDER BY captured_at,sha256', ids):
                fields = json.loads(row['fields_json'])
                observations.append(_observation(fields, row['captured_at'], 'capture:'+row['sha256'], row['listing_id'], 'capture'))
                feed['capture_count'] += 1
        finally: conn.close()
    for prop in properties:
        captured = by_listing.get(prop.get('listingId'))
        if captured:
            # Structured source location is for matching only; active user label remains explicit.
            prop.update({k: captured[k] for k in ('source','external_id','source_url','city','state','postal_code')})
            prop['source'] = str(prop.get('source', '')).lower()
    scout_path = root / 'scout/scout.sqlite3'
    if scout_path.is_file() and properties:
        conn = _read_only(scout_path)
        try:
            for row in conn.execute('SELECT s.id,s.seen_at,s.raw_payload_json,s.snapshot_hash,d.source FROM scout_sighting s JOIN scout_discovery d ON d.id=s.discovery_id ORDER BY s.id'):
                fields = json.loads(row['raw_payload_json']); fields['source'] = row['source']
                observations.append(_observation(fields, row['seen_at'], 'mail:'+str(row['id'])+':'+row['snapshot_hash'], None, 'email'))
                feed['email_count'] += 1
        finally: conn.close()
    return observations, feed


def _observation(fields, observed_at, identity, listing_id, kind):
    return {**{key: fields.get(key) for key in ('address','city','state','postal_code','price')},
            'source': str(fields.get('source') or '').lower(), 'listing_id': listing_id,
            'status': fields.get('listing_status'), 'observed_at': observed_at,
            'evidence_id': identity, 'input_kind': kind}


def store(root):
    return MonitorStore(Path(root) / 'monitor/monitor.sqlite3')


def refresh(root):
    with coordination_lock(root):
        props = active_properties(root); observations, feed = evidence(root, props)
        result = store(root).sync(props, observations)
        private_json(Path(root) / 'monitor/last-check.json', {'at': utc_now(), 'ok': True, 'feed': feed})
        return result


def observed_prices(properties, coverage):
    """Latest explicit asking quote, independent of buyer notes and immutable captures.

    A later manual price wins until a newer source observation arrives. Conflicting
    quotes at the same newest timestamp never get an arbitrary source preference.
    """
    def timestamp(value):
        try:
            parsed = datetime.fromisoformat(str(value).replace('Z', '+00:00'))
            return parsed.astimezone(timezone.utc) if parsed.tzinfo else None
        except (ValueError, TypeError): return None
    result = {}
    for prop in properties:
        manual_at = timestamp(prop.get('priceUpdatedAt'))
        candidates = []
        for item in coverage:
            price = item.get('price'); at = timestamp(item.get('price_observed_at'))
            if (item.get('property_id') != prop['id'] or isinstance(price, bool)
                    or not isinstance(price, (int, float)) or not 0 < price <= 1e10
                    or not at or manual_at and at <= manual_at): continue
            candidates.append((at, item))
        if not candidates: continue
        newest = max(at for at, item in candidates)
        latest = [item for at, item in candidates if at == newest]
        conflict = len({item['price'] for item in latest}) > 1
        chosen = sorted(latest, key=lambda item: item['source'])[0]
        result[prop['id']] = {'price': None if conflict else chosen['price'],
            'source': '' if conflict else chosen['source'], 'observed_at': newest.isoformat().replace('+00:00','Z'),
            'conflict': conflict, 'sources': sorted({item['source'] for item in latest})}
    return result


def payload(root):
    with coordination_lock(root):
        data = store(root).notifications(); props = active_properties(root); health = data['health']
        config = settings(root)
        configured = (CLIENT.is_file() and TOKEN_PATH.is_file() and bool(config.get('email_recipients')))
        counts = store(root).email_status()
        enabled = configured and config.get('email_enabled') is True
        state = 'uncertain' if counts['uncertain'] else 'failed' if counts['failed'] else 'connected' if enabled else 'paused'
        checked = {}
        try: checked = json.loads((Path(root) / 'monitor/last-check.json').read_text())
        except (OSError, ValueError): pass
        subscriptions = []
        for prop in props:
            coverage = [c for c in health.get('coverage', []) if c['property_id'] == prop['id']]
            if not coverage:
                subscriptions.append({'property_id': prop['id'], 'address': prop.get('address',''), 'source': prop.get('source',''), 'coverage': 'not_connected', 'message': 'No supported source facts yet. Capture this listing to establish a baseline.'})
            for item in coverage:
                subscriptions.append({**item, 'address': prop.get('address',''), 'coverage': 'provider_alerts_and_captures',
                    'message': ('Sources disagree; review the reported statuses before acting. ' if any(x['property_id']==prop['id'] for x in health.get('status_conflicts', [])) else '')+('Last monitor check failed; prior observations were retained. ' if checked.get('ok') is False else '')+'Supported provider emails are checked every five minutes, with up to twenty seconds of scheduling delay. Available changes are reconciled every minute; an open Homestead view refreshes every minute. Provider delivery can still delay updates. Captures refresh when you capture again. An observation time is not the exact market-change time; missing or unrecognized data never means sold.'})
        return {'events': [{k:v for k,v in e.items() if k not in ('evidence_id',)} for e in data['notifications']],
                'unread_count': data['unread_count'], 'subscriptions': subscriptions,
                'prices': observed_prices(props, health.get('coverage', [])),
                'delivery': {'configured': configured, 'enabled': enabled, 'state': state,
                    'message': ('A delivery is uncertain; check the sender’s Sent folder before retrying.' if counts['uncertain'] else 'An email failed; updates remain in your inbox and definite transient failures retry with a delay.' if counts['failed'] else 'Email connected. New meaningful updates go to the approved recipient; existing history is not emailed.' if enabled else 'Send-only authorization and private recipient configuration are required before email delivery.')},
                'last_check': checked.get('at'), 'email_counts': counts,
                'status_conflicts': health.get('status_conflicts', [])}


def mark_read(root, ids=None, all_read=False):
    with coordination_lock(root): return store(root).mark_read(ids, all_read)


def render_message(event):
    def shown(value):
        if event['kind'].startswith('price') and isinstance(value, (int, float)): return '${:,.0f}'.format(value)
        return str(value).replace('_', ' ')
    return ('Homestead: listing update', '\n'.join([
        'A home you track has a source-reported update.', '', 'Property: '+event['address'],
        'Change: '+shown(event['before'])+' → '+shown(event['after']), 'Source: '+event['source'],
        'First observed (UTC): '+event['observed_at'], '', 'Review in Homestead: https://homestead.example.com/',
        'If you planned a showing, reconfirm availability with your agent.']))


def send_pending(root, max_messages=3, *, refresh_sources=True):
    """Called by the worker only; UI reads/checks never send mail."""
    with coordination_lock(root):
        # The sandboxed worker asks the origin to ingest source SQLite facts first.
        # Membership is still revalidated here under the same cross-process lock.
        if refresh_sources: refresh(root)
        else: store(root).sync(active_properties(root), [])
        config = settings(root); database = store(root)
        if config.get('email_enabled') is not True: return {'sent': 0, 'enabled': False}
        recipients = config.get('email_recipients') or []
        if not recipients: return {'sent': 0, 'enabled': False}
        for recipient in recipients: database.queue_email(recipient, after_event_id=int(config.get('after_event_id', 0)))
        sent = 0
        for _ in range(max_messages):
            item = database.claim_email()
            if item is None: break
            try:
                auth = load_auth(CLIENT, TOKEN_PATH)
                subject, body = render_message(item['event'])
                receipt = send_notification(auth, item['recipient'], subject, body, item['message_id'], recipients)
                database.finish_email(item['id'], 'sent', receipt=receipt, claim_token=item['claim_token']); sent += 1
            except AmbiguousSendError:
                database.finish_email(item['id'], 'uncertain', error='Delivery could not be confirmed; automatic retry suppressed', claim_token=item['claim_token'])
            except TransientMailError:
                retry = (datetime.now(timezone.utc)+timedelta(minutes=min(360, 5*2**min(item['attempts'], 6)))).isoformat()
                database.finish_email(item['id'], 'failed', error='Provider temporarily unavailable', retry_at=retry if item['attempts'] < 5 else None, claim_token=item['claim_token'])
            except (ConfigurationError, PermanentMailError, MailError):
                database.finish_email(item['id'], 'failed', error='Mail authorization or provider configuration needs attention', claim_token=item['claim_token'])
        return {'sent': sent, 'enabled': True, 'delivery': database.email_status()}


def set_email_enabled(root, enabled):
    if not isinstance(enabled, bool): raise ValueError('enabled must be boolean')
    with coordination_lock(root):
        config = settings(root); database = store(root)
        if enabled:
            if not CLIENT.is_file() or not TOKEN_PATH.is_file() or not config.get('email_recipients'):
                raise ValueError('Send-only mail setup is not complete')
            config['after_event_id'] = database.notifications()['latest_event_id']
            config['enabled_at'] = utc_now()
        database.cancel_email()
        config['email_enabled'] = enabled
        private_json(Path(root)/'monitor/config.json', config)
        return {'ok': True, 'enabled': enabled}
