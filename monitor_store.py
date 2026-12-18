"""Durable tracked-listing changes and email outbox, using only Python stdlib.

This database is independent of the rebuildable listing index. The caller supplies
active Properties and source observations; this module never fetches pages, reads
credentials, changes buyer workflow state, or sends mail. The integration layer must
serialize state writes, sync, queue and send with its cross-process coordination lock.
All dates are UTC ISO-8601. Source observed time is not a sale's effective date.
"""

import hashlib
import json
import os
import re
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path


SCHEMA = """
CREATE TABLE IF NOT EXISTS subscription (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 property_id TEXT NOT NULL,
 epoch INTEGER NOT NULL,
 active INTEGER NOT NULL CHECK(active IN (0,1)),
 listing_id TEXT,
 identity_json TEXT NOT NULL,
 enabled_at TEXT NOT NULL,
 cancelled_at TEXT,
 UNIQUE(property_id, epoch)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_subscription
 ON subscription(property_id) WHERE active=1;
CREATE TABLE IF NOT EXISTS source_state (
 subscription_id INTEGER NOT NULL REFERENCES subscription(id),
 source TEXT NOT NULL,
 status TEXT, status_raw TEXT, status_at TEXT,
 price_cents INTEGER, price_at TEXT,
 last_observed_at TEXT,
 PRIMARY KEY(subscription_id, source)
);
CREATE TABLE IF NOT EXISTS observation_seen (
 subscription_id INTEGER NOT NULL REFERENCES subscription(id),
 source TEXT NOT NULL,
 evidence_id TEXT NOT NULL,
 observed_at TEXT NOT NULL,
 PRIMARY KEY(subscription_id,source,evidence_id)
);
CREATE TABLE IF NOT EXISTS event (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 subscription_id INTEGER NOT NULL REFERENCES subscription(id),
 property_id TEXT NOT NULL,
 listing_id TEXT,
 source TEXT NOT NULL,
 address TEXT NOT NULL,
 kind TEXT NOT NULL,
 title TEXT NOT NULL,
 before_json TEXT NOT NULL,
 after_json TEXT NOT NULL,
 before_raw TEXT,
 after_raw TEXT,
 evidence_id TEXT NOT NULL,
 observed_at TEXT NOT NULL,
 detected_at TEXT NOT NULL,
 read_at TEXT,
 UNIQUE(subscription_id,source,evidence_id,kind)
);
CREATE TABLE IF NOT EXISTS email_outbox (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 event_id INTEGER NOT NULL REFERENCES event(id),
 recipient TEXT NOT NULL,
 recipient_key TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN
  ('pending','sending','sent','failed','uncertain','cancelled')),
 attempts INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 retry_at TEXT,
 claim_token TEXT,
 provider_receipt TEXT,
 error TEXT,
 UNIQUE(event_id,recipient_key)
);
CREATE TABLE IF NOT EXISTS monitor_meta (
 key TEXT PRIMARY KEY,
 value_json TEXT NOT NULL
);
"""


def _json(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _stamp(value=None):
    if value is None:
        parsed = datetime.now(timezone.utc)
    elif isinstance(value, datetime):
        parsed = value
    else:
        try:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except (TypeError, ValueError) as exc:
            raise ValueError("expected an ISO-8601 observation timestamp") from exc
    if parsed.tzinfo is None:
        raise ValueError("timestamp requires a timezone")
    return parsed.astimezone(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")


def normalize_status(value, source=""):
    """Exact known source labels only: neither missing nor 'off market' means sold."""
    if not isinstance(value, str):
        return None
    key = re.sub(r"[\s_-]+", " ", value.strip().lower())
    common = {
        "active": "active", "for sale": "active", "new listing": "active",
        "coming soon": "coming_soon", "pending": "pending",
        "pending sale": "pending", "under contract": "pending",
        "contingent": "contingent", "active under contract": "contingent",
        "accepting backups": "contingent", "sold": "sold", "closed": "sold",
        "off market": "off_market", "withdrawn": "withdrawn",
        "cancelled": "withdrawn", "canceled": "withdrawn", "expired": "expired",
        "for rent": "for_rent",
    }
    source_specific = {
        "zillow": {"recently sold": "sold", "pending contingent": "contingent"},
        "redfin": {"active contingent": "contingent", "sale pending": "pending"},
    }
    return source_specific.get(str(source).strip().lower(), {}).get(key, common.get(key))


def _price_cents(value):
    if value is None or isinstance(value, bool) or value == "":
        return None
    try:
        parsed = Decimal(str(value).replace(",", "").replace("$", "").strip())
        if not parsed.is_finite() or parsed <= 0 or parsed > Decimal("10000000000"):
            return None
        return int((parsed * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    except (InvalidOperation, ValueError, TypeError):
        return None


def _money(cents):
    return cents // 100 if cents % 100 == 0 else cents / 100


def _text(value):
    return str(value or "").strip()


def _part(value):
    # Exact full-address comparison with conservative whitespace/case normalization.
    # No fuzzy streets, removed unit numbers, or invented ZIP/city components.
    return " ".join(_text(value).casefold().split())


def _address_key(value):
    parts = tuple(_part(value.get(key)) for key in ("address", "city", "state", "postal_code"))
    return parts if all(parts) else None


def _identity(prop):
    return {key: _text(prop.get(key)) for key in
            ("address", "city", "state", "postal_code", "source")}


class MonitorStore:
    """One instance per request/process is safe; every write is transactional.

    Public projections never expose email recipients, delivery errors or provider
    receipts. claim_email is private worker data and must never enter an API response.
    """

    def __init__(self, db_path):
        self.path = Path(db_path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.parent.chmod(0o700)
        os.close(os.open(self.path, os.O_CREAT | os.O_RDWR, 0o600))
        self.path.chmod(0o600)
        with self._read() as conn:
            conn.executescript(SCHEMA)
            conn.execute("PRAGMA user_version=1")
        self.path.chmod(0o600)

    def _connect(self):
        conn = sqlite3.connect(self.path, timeout=15)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("PRAGMA journal_mode=WAL")
        return conn

    @contextmanager
    def _read(self):
        conn = self._connect()
        try:
            yield conn
        finally:
            conn.close()

    @contextmanager
    def _write(self):
        conn = self._connect()
        try:
            conn.execute("BEGIN IMMEDIATE")
            yield conn
            conn.commit()
        except BaseException:
            conn.rollback()
            raise
        finally:
            conn.close()

    def sync(self, properties, observations, now=None):
        """Reconcile active tracking and consume a bounded source observation batch.

        Each property's fresh tracking epoch baselines the *whole* first batch for
        each source silently, oldest first. Subsequent first-known fields also
        baseline silently. Sort by observation time, then evidence ID. Old field
        values never overwrite newer knowledge. Missing/error observations cannot
        create market events. Caller must supply the complete active properties list.
        """
        stamp = _stamp(now)
        if not isinstance(properties, (list, tuple)) or not isinstance(observations, (list, tuple)):
            raise ValueError("properties and observations must be lists")
        props = {}
        for prop in properties:
            if not isinstance(prop, dict) or not _text(prop.get("id")):
                raise ValueError("each property requires its stable id")
            property_id = _text(prop["id"])
            if property_id in props:
                raise ValueError("active property ids must be unique")
            props[property_id] = prop
        result = {key: 0 for key in ("created_events", "baselined", "matched", "unmatched",
                                     "ambiguous", "ignored_old", "invalid", "duplicates", "cancelled")}
        with self._write() as conn:
            active = {row["property_id"]: row for row in
                      conn.execute("SELECT * FROM subscription WHERE active=1")}
            for property_id, row in active.items():
                if property_id not in props:
                    conn.execute("UPDATE subscription SET active=0,cancelled_at=? WHERE id=?",
                                 (stamp, row["id"]))
                    cursor = conn.execute("""UPDATE email_outbox SET state='cancelled',updated_at=?,retry_at=NULL
                        WHERE event_id IN (SELECT id FROM event WHERE subscription_id=?)
                        AND state IN ('pending','failed')""", (stamp, row["id"]))
                    result["cancelled"] += cursor.rowcount
            subscriptions = {}
            enabled_times = {}
            for property_id, prop in props.items():
                identity = _json(_identity(prop))
                listing_id = _text(prop.get("listingId") or prop.get("listing_id")) or None
                previous = active.get(property_id)
                if previous is None:
                    epoch = conn.execute("SELECT COALESCE(MAX(epoch),0)+1 FROM subscription WHERE property_id=?",
                                         (property_id,)).fetchone()[0]
                    cursor = conn.execute("""INSERT INTO subscription
                        (property_id,epoch,active,listing_id,identity_json,enabled_at) VALUES(?,?,1,?,?,?)""",
                                          (property_id, epoch, listing_id, identity, stamp))
                    subscription_id = cursor.lastrowid
                else:
                    subscription_id = previous["id"]
                    conn.execute("UPDATE subscription SET listing_id=?,identity_json=? WHERE id=?",
                                 (listing_id, identity, subscription_id))
                subscriptions[property_id] = subscription_id
                enabled_times[property_id] = previous["enabled_at"] if previous is not None else stamp

            by_listing, by_address = {}, {}
            for property_id, prop in props.items():
                listing_id = _text(prop.get("listingId") or prop.get("listing_id"))
                if listing_id:
                    by_listing.setdefault(listing_id, []).append(property_id)
                address = _address_key(prop)
                if address:
                    by_address.setdefault(address, []).append(property_id)
            groups = {}
            for observation in observations:
                if not isinstance(observation, dict) or observation.get("error"):
                    result["invalid"] += 1
                    continue
                source = _text(observation.get("source")).lower()
                evidence_id = _text(observation.get("evidence_id"))
                if source not in ("zillow", "redfin") or not evidence_id:
                    result["invalid"] += 1
                    continue
                try:
                    observed_at = _stamp(observation.get("observed_at")) if observation.get("observed_at") else None
                except ValueError:
                    observed_at = None
                if observed_at is None or observed_at > stamp:
                    result["invalid"] += 1
                    continue
                listing_id = _text(observation.get("listing_id"))
                matches = by_listing.get(listing_id, []) if listing_id else []
                if not matches:
                    matches = by_address.get(_address_key(observation), [])
                if len(matches) != 1:
                    result["ambiguous" if len(matches) > 1 else "unmatched"] += 1
                    continue
                property_id = matches[0]
                result["matched"] += 1
                groups.setdefault((property_id, source), []).append((observed_at, evidence_id, observation))

            for (property_id, source), rows in groups.items():
                subscription_id = subscriptions[property_id]
                state = conn.execute("SELECT * FROM source_state WHERE subscription_id=? AND source=?",
                                     (subscription_id, source)).fetchone()
                fresh_source = state is None
                current = dict(state) if state else {
                    "status": None, "status_raw": None, "status_at": None,
                    "price_cents": None, "price_at": None, "last_observed_at": None}
                for observed_at, evidence_id, observation in sorted(rows, key=lambda item: (item[0], item[1])):
                    cursor = conn.execute("""INSERT OR IGNORE INTO observation_seen
                        (subscription_id,source,evidence_id,observed_at) VALUES(?,?,?,?)""",
                                          (subscription_id, source, evidence_id, observed_at))
                    if not cursor.rowcount:
                        result["duplicates"] += 1
                        continue
                    current["last_observed_at"] = max(current["last_observed_at"] or observed_at, observed_at)
                    raw_status = _text(observation.get("status")) or None
                    normalized = normalize_status(raw_status, source)
                    price = _price_cents(observation.get("price"))
                    for field, value, time_field, raw in (
                            ("status", normalized, "status_at", raw_status),
                            ("price_cents", price, "price_at", None)):
                        if value is None:
                            continue
                        old, old_time = current[field], current[time_field]
                        if old_time is not None and observed_at <= old_time:
                            if old != value:
                                result["ignored_old"] += 1
                            continue
                        if old is None:
                            result["baselined"] += 1
                        elif old != value and not fresh_source and observed_at > enabled_times[property_id]:
                            kind = "status_change" if field == "status" else "price_change"
                            title = ("Listing status changed" if field == "status" else
                                     "Price decreased" if value < old else "Price increased")
                            before, after = (old, value) if field == "status" else (_money(old), _money(value))
                            cursor = conn.execute("""INSERT OR IGNORE INTO event
                                (subscription_id,property_id,listing_id,source,address,kind,title,
                                 before_json,after_json,before_raw,after_raw,evidence_id,observed_at,detected_at)
                                VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                                                  (subscription_id, property_id,
                                                   _text(props[property_id].get("listingId") or props[property_id].get("listing_id")) or None,
                                                   source, _text(props[property_id].get("address")), kind, title,
                                                   _json(before), _json(after), current["status_raw"] if field == "status" else None,
                                                   raw, evidence_id, observed_at, stamp))
                            result["created_events"] += cursor.rowcount
                        current[field], current[time_field] = value, observed_at
                        if field == "status":
                            current["status_raw"] = raw
                conn.execute("""INSERT INTO source_state
                    (subscription_id,source,status,status_raw,status_at,price_cents,price_at,last_observed_at)
                    VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(subscription_id,source) DO UPDATE SET
                    status=excluded.status,status_raw=excluded.status_raw,status_at=excluded.status_at,
                    price_cents=excluded.price_cents,price_at=excluded.price_at,last_observed_at=excluded.last_observed_at""",
                             (subscription_id, source, current["status"], current["status_raw"], current["status_at"],
                              current["price_cents"], current["price_at"], current["last_observed_at"]))
            health = {"last_sync_at": stamp, "tracked_count": len(props),
                      "matched_observations": result["matched"], "unmatched_observations": result["unmatched"],
                      "ambiguous_observations": result["ambiguous"], "invalid_observations": result["invalid"],
                      "coverage_note": "Changes are reported only when supported source evidence arrives; silence does not confirm market status."}
            conn.execute("INSERT OR REPLACE INTO monitor_meta(key,value_json) VALUES('health',?)", (_json(health),))
            result["health"] = self._health(conn)
        return result

    def _health(self, conn):
        row = conn.execute("SELECT value_json FROM monitor_meta WHERE key='health'").fetchone()
        health = json.loads(row[0]) if row else {"last_sync_at": None, "tracked_count": 0}
        health["observed_property_count"] = conn.execute("""SELECT COUNT(DISTINCT s.id)
            FROM subscription s JOIN source_state t ON t.subscription_id=s.id WHERE s.active=1""").fetchone()[0]
        health["status_baseline_count"] = conn.execute("""SELECT COUNT(DISTINCT s.id)
            FROM subscription s JOIN source_state t ON t.subscription_id=s.id
            WHERE s.active=1 AND t.status IS NOT NULL""").fetchone()[0]
        health["price_baseline_count"] = conn.execute("""SELECT COUNT(DISTINCT s.id)
            FROM subscription s JOIN source_state t ON t.subscription_id=s.id
            WHERE s.active=1 AND t.price_cents IS NOT NULL""").fetchone()[0]
        health["latest_observation_at"] = conn.execute("""SELECT MAX(t.last_observed_at)
            FROM source_state t JOIN subscription s ON t.subscription_id=s.id WHERE s.active=1""").fetchone()[0]
        health["sources"] = [dict(row) for row in conn.execute("""SELECT t.source,
            COUNT(*) AS tracked_sources,MAX(t.last_observed_at) AS last_observed_at,
            MAX(t.status_at) AS last_status_observed_at,MAX(t.price_at) AS last_price_observed_at
            FROM source_state t JOIN subscription s ON t.subscription_id=s.id
            WHERE s.active=1 GROUP BY t.source ORDER BY t.source""")]
        health["coverage"] = [dict(row) for row in conn.execute("""SELECT s.property_id,t.source,
            t.status,t.status_raw AS raw_status,t.status_at AS status_observed_at,
            t.price_cents,t.price_at AS price_observed_at,t.last_observed_at
            FROM subscription s JOIN source_state t ON t.subscription_id=s.id
            WHERE s.active=1 ORDER BY s.property_id,t.source""")]
        by_property = {}
        for item in health["coverage"]:
            cents = item.pop("price_cents")
            item["price"] = _money(cents) if cents is not None else None
            if item["status"] is not None:
                by_property.setdefault(item["property_id"], {})[item["source"]] = item["status"]
        health["status_conflicts"] = [{"property_id": property_id, "sources": sources}
                                      for property_id, sources in by_property.items()
                                      if len(set(sources.values())) > 1]
        health["status_conflict_count"] = len(health["status_conflicts"])
        return health

    @staticmethod
    def _event(row):
        return {"id": row["id"], "property_id": row["property_id"], "listing_id": row["listing_id"],
                "address": row["address"], "source": row["source"], "kind": row["kind"], "title": row["title"],
                "before": json.loads(row["before_json"]), "after": json.loads(row["after_json"]),
                "before_raw": row["before_raw"], "after_raw": row["after_raw"], "raw_status": row["after_raw"],
                "evidence_id": row["evidence_id"], "observed_at": row["observed_at"],
                "detected_at": row["detected_at"], "read_at": row["read_at"]}

    def notifications(self, limit=100):
        if isinstance(limit, bool) or not isinstance(limit, int) or not 1 <= limit <= 500:
            raise ValueError("limit must be from 1 to 500")
        with self._read() as conn:
            return {"notifications": [self._event(row) for row in conn.execute(
                        "SELECT * FROM event ORDER BY id DESC LIMIT ?", (limit,))],
                    "unread_count": conn.execute("SELECT COUNT(*) FROM event WHERE read_at IS NULL").fetchone()[0],
                    "latest_event_id": conn.execute("SELECT COALESCE(MAX(id),0) FROM event").fetchone()[0],
                    "health": self._health(conn)}

    def mark_read(self, ids=None, all_read=False, now=None):
        stamp = _stamp(now)
        if not isinstance(all_read, bool):
            raise ValueError("all_read must be boolean")
        if all_read and ids is not None:
            raise ValueError("provide ids or all_read, not both")
        if not all_read and (not isinstance(ids, (list, tuple)) or len(ids) > 500 or any(
                isinstance(i, bool) or not isinstance(i, int) or i <= 0 for i in ids)):
            raise ValueError("ids must be a bounded list of positive event ids")
        with self._write() as conn:
            if all_read:
                cursor = conn.execute("UPDATE event SET read_at=? WHERE read_at IS NULL", (stamp,))
            elif ids:
                cursor = conn.execute("UPDATE event SET read_at=? WHERE read_at IS NULL AND id IN (" +
                                      ",".join("?" for _ in ids) + ")", (stamp, *ids))
            else:
                cursor = None
            return {"updated": cursor.rowcount if cursor else 0,
                    "unread_count": conn.execute("SELECT COUNT(*) FROM event WHERE read_at IS NULL").fetchone()[0]}

    def queue_email(self, recipient, after_event_id=0, now=None):
        """Queue active-epoch events after an explicit enable watermark, idempotently.

        The caller owns validated configuration and the enable watermark; this method
        neither discovers recipients nor authorizes sending. Never expose this row data.
        """
        stamp = _stamp(now)
        if not isinstance(recipient, str) or len(recipient) > 254 or not re.fullmatch(
                r"[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+", recipient):
            raise ValueError("one plain email address is required")
        if isinstance(after_event_id, bool) or not isinstance(after_event_id, int) or after_event_id < 0:
            raise ValueError("after_event_id must be a nonnegative integer")
        key = hashlib.sha256(recipient.casefold().encode()).hexdigest()
        with self._write() as conn:
            cursor = conn.execute("""INSERT OR IGNORE INTO email_outbox
                (event_id,recipient,recipient_key,state,created_at,updated_at)
                SELECT e.id,?,?,'pending',?,? FROM event e JOIN subscription s ON e.subscription_id=s.id
                WHERE s.active=1 AND e.id>?""", (recipient, key, stamp, stamp, after_event_id))
            return {"queued": cursor.rowcount}

    def claim_email(self, now=None):
        """Claim one due message. Recipient is private worker output, never API data."""
        stamp = _stamp(now)
        with self._write() as conn:
            conn.execute("""UPDATE email_outbox SET state='cancelled',updated_at=?,retry_at=NULL
                WHERE state IN ('pending','failed') AND event_id IN
                (SELECT e.id FROM event e JOIN subscription s ON e.subscription_id=s.id WHERE s.active=0)""", (stamp,))
            row = conn.execute("""SELECT o.id FROM email_outbox o JOIN event e ON o.event_id=e.id
                JOIN subscription s ON e.subscription_id=s.id WHERE s.active=1 AND
                (o.state='pending' OR (o.state='failed' AND o.retry_at IS NOT NULL AND o.retry_at<=?))
                ORDER BY o.id LIMIT 1""", (stamp,)).fetchone()
            if row is None:
                return None
            token = uuid.uuid4().hex
            conn.execute("""UPDATE email_outbox SET state='sending',attempts=attempts+1,
                claim_token=?,updated_at=?,retry_at=NULL WHERE id=?""", (token, stamp, row["id"]))
            claimed = dict(conn.execute("SELECT * FROM email_outbox WHERE id=?", (row["id"],)).fetchone())
            claimed["event"] = self._event(conn.execute("SELECT * FROM event WHERE id=?", (claimed["event_id"],)).fetchone())
            claimed["message_id"] = f"<homestead-listing-{claimed['id']}-{claimed['recipient_key'][:16]}@homestead.local>"
            return claimed

    def finish_email(self, outbox_id, state, receipt=None, error=None, retry_at=None, now=None, claim_token=None):
        """Only definitive failures may retry. Ambiguous sends become uncertain."""
        stamp = _stamp(now)
        if state not in ("sent", "failed", "uncertain"):
            raise ValueError("finish state must be sent, failed or uncertain")
        if retry_at is not None and state != "failed":
            raise ValueError("only definite failures can have a retry time")
        retry = _stamp(retry_at) if retry_at is not None else None
        with self._write() as conn:
            row = conn.execute("SELECT * FROM email_outbox WHERE id=?", (outbox_id,)).fetchone()
            if row is None or row["state"] != "sending" or (claim_token is not None and claim_token != row["claim_token"]):
                raise ValueError("outbox row is not owned by this active send claim")
            conn.execute("""UPDATE email_outbox SET state=?,provider_receipt=?,error=?,retry_at=?,
                updated_at=?,claim_token=NULL WHERE id=?""",
                         (state, _text(receipt)[:300] or None, _text(error)[:300] or None, retry, stamp, outbox_id))
            return {"id": outbox_id, "state": state}

    def retry_email(self, outbox_id, now=None):
        stamp = _stamp(now)
        with self._write() as conn:
            cursor = conn.execute("""UPDATE email_outbox SET state='pending',updated_at=?,retry_at=NULL
                WHERE id=? AND state='failed' AND event_id IN
                (SELECT e.id FROM event e JOIN subscription s ON e.subscription_id=s.id WHERE s.active=1)""",
                                  (stamp, outbox_id))
            if not cursor.rowcount:
                raise ValueError("only definite failed deliveries for active tracked homes may retry")
            return {"id": outbox_id, "state": "pending"}

    def recover_sending(self, now=None):
        """Startup only, under caller lock: interrupted sends are delivery-uncertain."""
        stamp = _stamp(now)
        with self._write() as conn:
            cursor = conn.execute("""UPDATE email_outbox SET state='uncertain',updated_at=?,claim_token=NULL,
                retry_at=NULL,error='Sender interrupted; delivery was not confirmed' WHERE state='sending'""", (stamp,))
            return {"uncertain": cursor.rowcount}

    def cancel_email(self, now=None):
        """Cancel unsent mail when disabling/changing email configuration.

        Do this under the integration lock before publishing changed configuration.
        Already sending/uncertain rows remain evidence of potentially delivered mail.
        """
        stamp = _stamp(now)
        with self._write() as conn:
            cursor = conn.execute("""UPDATE email_outbox SET state='cancelled',updated_at=?,retry_at=NULL
                WHERE state IN ('pending','failed')""", (stamp,))
            return {"cancelled": cursor.rowcount}

    def email_status(self):
        with self._read() as conn:
            counts = {state: 0 for state in ("pending", "sending", "sent", "failed", "uncertain", "cancelled")}
            counts.update({row["state"]: row["n"] for row in conn.execute(
                "SELECT state,COUNT(*) AS n FROM email_outbox GROUP BY state")})
            return counts
