import http.client
import json
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from contextlib import contextmanager

@contextmanager
def fixture_db(path):
    conn=sqlite3.connect(path)
    try:
        with conn: yield conn
    finally: conn.close()

import server
import monitor_service as service
import monitor_worker as worker
from monitor_store import MonitorStore
from monitor_mail import AmbiguousSendError, TransientMailError


class MonitorIntegrationTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.root = Path(self.temp.name)
        self.props = [{'id':'p-redfin-123','listingId':'redfin-123','source':'Redfin','address':'1 Sample St','city':'Garland, TX 75040','status':'touring','notes':'DO NOT EMAIL THIS'}]
        service.private_json(self.root/'state/state.json', {service.STATE_KEY:json.dumps({'properties':self.props,'showingDay':{'date':'2026-10-24'}})})
        self.original = (self.root/'state/state.json').read_bytes()
        self.scout = self.root/'scout/scout.sqlite3'; self.scout.parent.mkdir()
        with fixture_db(self.scout) as c:
            c.executescript('CREATE TABLE scout_discovery(id INTEGER PRIMARY KEY,source TEXT,price INTEGER,listing_status TEXT); CREATE TABLE scout_sighting(id INTEGER PRIMARY KEY,discovery_id INTEGER,seen_at TEXT,raw_payload_json TEXT,snapshot_hash TEXT);')
            c.execute('INSERT INTO scout_discovery VALUES(1,?,?,?)',('redfin',1,'SOLD'))
        self.capture = self.root/'listings/listings.sqlite3'; self.capture.parent.mkdir()
        with fixture_db(self.capture) as c:
            c.executescript('CREATE TABLE listing(listing_id TEXT,source TEXT,external_id TEXT,source_url TEXT,address TEXT,city TEXT,state TEXT,postal_code TEXT); CREATE TABLE capture(listing_id TEXT,sha256 TEXT,captured_at TEXT,fields_json TEXT);')
            c.execute('INSERT INTO listing VALUES(?,?,?,?,?,?,?,?)',('redfin-123','Redfin','123','https://www.redfin.com/example','1 Sample St','Garland','TX','75040'))
        self.add_capture('initial','2026-01-01T10:00:00Z','Active',400000)

    def tearDown(self): self.temp.cleanup()

    def add_capture(self, identity, at, status, price):
        fields={'source':'Redfin','address':'1 Sample St','city':'Garland','state':'TX','postal_code':'75040','listing_status':status,'price':price}
        with fixture_db(self.capture) as c: c.execute('INSERT INTO capture VALUES(?,?,?,?)',('redfin-123',identity,at,json.dumps(fields)))

    def test_real_feed_reads_immutable_sighting_not_mutable_summary(self):
        fields={'source':'redfin','address':'1 Sample St','city':'Garland','state':'TX','postal_code':'75040','listing_status':'Active','price':400000}
        with fixture_db(self.scout) as c: c.execute('INSERT INTO scout_sighting VALUES(1,1,?,?,?)',('2026-01-02T10:00:00Z',json.dumps(fields),'fake-hash'))
        result=service.refresh(self.root); self.assertEqual(result['created_events'],0)
        data=service.payload(self.root)
        self.assertEqual(data['subscriptions'][0]['status'],'active')
        self.assertNotIn('email_recipients',json.dumps(data)); self.assertNotIn('DO NOT EMAIL',json.dumps(data))
        self.assertEqual((self.root/'state/state.json').read_bytes(),self.original)
        with fixture_db(self.scout) as c: self.assertEqual(c.execute('SELECT COUNT(*) FROM scout_sighting').fetchone()[0],1)

    def test_current_prices_survive_reopen_without_rewriting_capture_or_household_state(self):
        service.refresh(self.root)
        with service.store(self.root)._write() as c:c.execute("UPDATE subscription SET enabled_at='2026-01-01T00:00:00Z'")
        self.add_capture('new-price','2026-01-03T10:00:00Z','Active',390000)
        service.refresh(self.root)
        data=service.payload(self.root)
        self.assertEqual(data['prices']['p-redfin-123']['price'],390000)
        self.assertEqual(service.payload(self.root)['prices'],data['prices'])
        self.assertEqual((self.root/'state/state.json').read_bytes(),self.original)
        with fixture_db(self.capture) as c:
            original=json.loads(c.execute("SELECT fields_json FROM capture WHERE sha256='initial'").fetchone()[0])
            self.assertEqual(original['price'],400000)
        self.assertNotIn('DO NOT EMAIL',json.dumps(data['prices']))

    def test_new_source_change_does_not_change_buyer_or_showing_state(self):
        service.refresh(self.root)
        # Establish later observations relative to the actual subscription clock.
        with service.store(self.root)._write() as c: c.execute("UPDATE subscription SET enabled_at='2026-01-01T00:00:00Z'")
        self.add_capture('second','2026-01-02T10:00:00Z','Pending',390000)
        self.assertEqual(service.refresh(self.root)['created_events'],2)
        self.assertEqual(service.refresh(self.root)['created_events'],0)
        self.assertEqual((self.root/'state/state.json').read_bytes(),self.original)
        events=service.payload(self.root)['events']; service.mark_read(self.root,[events[0]['id']])
        self.assertEqual(service.payload(self.root)['unread_count'],1)

    def changed_store(self):
        service.refresh(self.root)
        with service.store(self.root)._write() as c: c.execute("UPDATE subscription SET enabled_at='2026-01-01T00:00:00Z'")
        self.add_capture('next','2026-01-02T10:00:00Z','Pending',400000); service.refresh(self.root)
        service.private_json(self.root/'monitor/config.json',{'email_enabled':True,'email_recipients':['approved@example.com'],'after_event_id':0})

    def test_sender_renders_only_approved_event_fields(self):
        self.changed_store()
        with patch.object(service,'load_auth',return_value={'test':True}), patch.object(service,'send_notification',return_value='fake-receipt') as send:
            self.assertEqual(service.send_pending(self.root)['sent'],1)
            self.assertEqual(service.send_pending(self.root)['sent'],0)
            args=send.call_args.args
            self.assertEqual(args[1],'approved@example.com');self.assertNotIn('DO NOT EMAIL',args[3]);self.assertNotIn('2026-10-24',args[3])
            self.assertIn('pending',args[3])

    def test_removal_cancels_before_provider_handoff(self):
        self.changed_store();service.store(self.root).queue_email('approved@example.com')
        service.private_json(self.root/'state/state.json',{service.STATE_KEY:json.dumps({'properties':[]})})
        with patch.object(service,'send_notification') as send:
            self.assertEqual(service.send_pending(self.root)['sent'],0);send.assert_not_called()
        self.assertEqual(service.store(self.root).email_status()['cancelled'],1)

    def test_worker_handoff_revalidates_removal_without_reading_source_databases(self):
        self.changed_store(); service.store(self.root).queue_email('approved@example.com')
        service.private_json(self.root/'state/state.json',{service.STATE_KEY:json.dumps({'properties':[]})})
        with patch.object(service,'evidence',side_effect=AssertionError('Worker must not open source DBs')), patch.object(service,'send_notification') as send:
            self.assertEqual(service.send_pending(self.root,refresh_sources=False)['sent'],0)
            send.assert_not_called()
        self.assertEqual(service.store(self.root).email_status()['cancelled'],1)

    def test_ambiguous_send_is_not_automatically_retried(self):
        self.changed_store()
        with patch.object(service,'load_auth',return_value={}), patch.object(service,'send_notification',side_effect=AmbiguousSendError('unknown')) as send:
            service.send_pending(self.root); service.send_pending(self.root)
            self.assertEqual(send.call_count,1)
        self.assertEqual(service.store(self.root).email_status()['uncertain'],1)

    def test_definite_transient_failure_gets_bounded_backoff(self):
        self.changed_store()
        with patch.object(service,'load_auth',return_value={}), patch.object(service,'send_notification',side_effect=TransientMailError('temporary')) as send:
            service.send_pending(self.root); service.send_pending(self.root);self.assertEqual(send.call_count,1)
        self.assertEqual(service.store(self.root).email_status()['failed'],1)

    def test_corrupt_state_blocks_sending_instead_of_guessing_membership(self):
        self.changed_store();(self.root/'state/state.json').write_text('broken')
        with patch.object(service,'send_notification') as send:
            with self.assertRaises(ValueError): service.send_pending(self.root)
            send.assert_not_called()

    def test_pause_cancels_unsent_and_preserves_inbox(self):
        self.changed_store();service.store(self.root).queue_email('approved@example.com')
        self.assertFalse(service.set_email_enabled(self.root,False)['enabled'])
        self.assertEqual(service.store(self.root).email_status()['cancelled'],1)
        self.assertEqual(len(service.payload(self.root)['events']),1)
        self.assertEqual((self.root/'monitor/config.json').stat().st_mode & 0o777,0o600)

    def test_missing_sender_cannot_be_enabled(self):
        service.refresh(self.root)
        with patch.object(service,'CLIENT',self.root/'absent-client'), patch.object(service,'TOKEN_PATH',self.root/'absent-token'):
            with self.assertRaises(ValueError): service.set_email_enabled(self.root,True)



class MonitorApiTest(unittest.TestCase):
    add_capture = MonitorIntegrationTest.add_capture
    changed_store = MonitorIntegrationTest.changed_store
    def setUp(self):
        MonitorIntegrationTest.setUp(self);self.old_root=server.DATA_DIR;self.old_state=server.STATE_FILE
        server.DATA_DIR=self.root;server.STATE_FILE=self.root/'state/state.json'
        self.http=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
        self.thread=threading.Thread(target=self.http.serve_forever,daemon=True);self.thread.start()

    def tearDown(self):
        self.http.shutdown();self.http.server_close();self.thread.join()
        server.DATA_DIR=self.old_root;server.STATE_FILE=self.old_state;MonitorIntegrationTest.tearDown(self)

    def request(self,path,body=None):
        c=http.client.HTTPConnection('127.0.0.1',self.http.server_port)
        c.request('POST' if body is not None else 'GET',path,json.dumps(body) if body is not None else None,{'Content-Type':'application/json'})
        response=c.getresponse();result=(response.status,dict(response.getheaders()),json.loads(response.read()));c.close();return result

    def test_http_inbox_and_read_roundtrip_are_private_no_store(self):
        self.changed_store()
        status,headers,data=self.request('/api/notifications')
        self.assertEqual((status,headers['Cache-Control'],data['unread_count']),(200,'no-store',1))
        self.assertNotIn('approved@example.com',json.dumps(data))
        self.assertEqual(data['prices']['p-redfin-123']['price'],400000)
        self.assertEqual(self.request('/api/notifications/read',{'ids':[str(data['events'][0]['id'])]})[0],200)
        self.assertEqual(self.request('/api/notifications')[2]['unread_count'],0)
        self.assertEqual(self.request('/api/notifications/read',{'ids':['not-an-id']})[0],400)

    def test_worker_reconciles_via_loopback_origin_without_email_side_effect(self):
        with patch.object(service,'send_notification') as send:
            result=worker.refresh_from_origin(self.http.server_port)
            self.assertEqual(result['created_events'],0); send.assert_not_called()

    def test_refresh_endpoint_never_sends_mail(self):
        self.changed_store()
        with patch.object(service,'send_notification') as send:
            self.assertEqual(self.request('/api/monitor/check',{})[0],200)
            self.request('/api/notifications');send.assert_not_called()


if __name__=='__main__': unittest.main()
