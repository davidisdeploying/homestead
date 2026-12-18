"""Bounded monitor reconciliation and outbox delivery; no page crawler."""
import http.client
import json
import os
import sys
from pathlib import Path
from monitor_service import coordination_lock, send_pending, store, private_json, utc_now


def refresh_from_origin(port=8772):
    """Origin owns source SQLite access, including transient WAL sidecars."""
    client = http.client.HTTPConnection('127.0.0.1', port, timeout=30)
    try:
        client.request('POST', '/api/monitor/check', b'{}', {'Content-Type':'application/json'})
        response = client.getresponse()
        content = response.read(65537)
        if response.status != 200 or len(content) > 65536:
            raise RuntimeError('Origin reconciliation unavailable')
        result = json.loads(content)
        if not isinstance(result, dict) or not isinstance(result.get('created_events'), int):
            raise RuntimeError('Invalid reconciliation result')
        return result
    finally:
        client.close()


def main():
    root = Path(os.environ.get('HOMESTEAD_DATA_DIR', '/var/lib/homestead'))
    try:
        result = refresh_from_origin()
        with coordination_lock(root):
            # A previous short-lived worker that died mid-handoff cannot claim failure.
            store(root).recover_sending()
            sent = send_pending(root, refresh_sources=False)
        print(json.dumps({'ok': True, 'new_events': result['created_events'], **sent}))
        return 0
    except Exception:
        private_json(root/'monitor/last-check.json', {'at':utc_now(),'ok':False,'error':'Monitor check failed; prior source facts were retained'})
        print(json.dumps({'ok':False,'error':'Monitor check failed; see private state and service diagnostics'}))
        return 1


if __name__ == '__main__': sys.exit(main())
