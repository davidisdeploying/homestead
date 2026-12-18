"""Synthetic, isolated behavioral tests; no live data, network, or mail transport."""

import json
import tempfile
import unittest
from pathlib import Path

from monitor_store import MonitorStore, normalize_status


T0 = "2026-10-18T10:00:00Z"
T1 = "2026-10-18T11:00:00Z"
T2 = "2026-10-18T12:00:00Z"
T3 = "2026-10-18T13:00:00Z"
T4 = "2026-10-18T14:00:00Z"
PROP = {"id": "p-zillow-100", "listingId": "zillow-100", "source": "zillow",
        "address": "1 Example Rd Apt 2", "city": "Garland", "state": "TX", "postal_code": "75040",
        "status": "touring", "notes": "Buyer-owned note"}


def observation(evidence="a", at=T0, status="FOR_SALE", price=400000, **extra):
    return {"listing_id": "zillow-100", "source": "Zillow", "address": PROP["address"],
            "city": "Garland", "state": "TX", "postal_code": "75040",
            "status": status, "price": price, "observed_at": at, "evidence_id": evidence, **extra}


class MonitorFixture(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / "monitor.sqlite3"
        self.store = MonitorStore(self.path)

    def tearDown(self):
        self.tmp.cleanup()

    def baseline(self, status="FOR_SALE", price=400000):
        result = self.store.sync([PROP], [observation(status=status, price=price)], now=T0)
        self.assertEqual(result["created_events"], 0)
        return result

    def change(self, evidence="b", at=T1, status="PENDING", price=390000):
        return self.store.sync([PROP], [observation(evidence, at, status, price)], now=at)

    def events(self):
        return self.store.notifications()["notifications"]


class MonitorTests(MonitorFixture):
    def test_first_history_batch_is_silent_sorted_baseline(self):
        self.store.sync([PROP], [observation("c", T2, "SOLD", 390000),
                                observation("a", T0, "FOR_SALE", 410000),
                                observation("b", T1, "PENDING", 400000)], now=T2)
        self.assertEqual(self.events(), [])
        result = self.change("d", T3, "FOR_SALE", 400000)
        self.assertEqual(result["created_events"], 2)
        status = next(event for event in self.events() if event["kind"] == "status_change")
        self.assertEqual((status["before"], status["after"]), ("sold", "active"))

    def test_status_and_price_transitions_preserve_raw_and_buyer_state(self):
        original = json.dumps(PROP, sort_keys=True)
        self.baseline()
        result = self.change()
        self.assertEqual(result["created_events"], 2)
        status = next(event for event in self.events() if event["kind"] == "status_change")
        self.assertEqual((status["before"], status["after"]), ("active", "pending"))
        self.assertEqual((status["before_raw"], status["after_raw"]), ("FOR_SALE", "PENDING"))
        self.assertEqual(json.dumps(PROP, sort_keys=True), original)
        self.change("c", T2, "SOLD", 390000)
        self.assertEqual(len(self.events()), 3)

    def test_semantic_status_alias_and_price_format_do_not_duplicate(self):
        self.baseline()
        result = self.change("b", T1, "For sale", "$400,000.00")
        self.assertEqual(result["created_events"], 0)
        self.assertEqual(self.events(), [])

    def test_repeated_evidence_and_overlapping_batches_are_idempotent(self):
        self.baseline()
        changed = observation("b", T1, "PENDING", 390000)
        self.store.sync([PROP], [changed], now=T1)
        result = self.store.sync([PROP], [observation(), changed], now=T2)
        self.assertEqual((result["created_events"], result["duplicates"]), (0, 2))
        self.assertEqual(len(self.events()), 2)

    def test_price_oscillations_are_distinct_events(self):
        self.baseline()
        self.change("b", T1, "FOR_SALE", 390000)
        self.change("c", T2, "FOR_SALE", 400000)
        self.change("d", T3, "FOR_SALE", 390000)
        self.assertEqual([event["after"] for event in reversed(self.events())], [390000, 400000, 390000])

    def test_independent_unknown_fields_baseline_when_first_known(self):
        self.baseline(status=None, price=None)
        self.change("b", T1, "PENDING", None)
        self.change("c", T2, None, 390000)
        self.assertEqual(self.events(), [])
        self.change("d", T3, "SOLD", 385000)
        self.assertEqual(len(self.events()), 2)

    def test_unknown_missing_and_errors_never_imply_sold_or_zero_price(self):
        self.baseline()
        for index, status in enumerate((None, "Not sold", "404", "Captcha", "unknown", "")):
            self.store.sync([PROP], [observation(str(index), T1, status, None)], now=T1)
        self.store.sync([PROP], [observation("bad", T2, "SOLD", 1, error="Source unavailable")], now=T2)
        self.assertEqual(self.events(), [])
        coverage = self.store.notifications()["health"]["coverage"][0]
        self.assertEqual(coverage["status"], "active")
        self.assertTrue(coverage["status_observed_at"].startswith("2026-10-18T10:00:00"))

    def test_off_market_is_its_own_state(self):
        self.baseline()
        self.change("b", T1, "Off market", None)
        self.assertEqual(self.events()[0]["after"], "off_market")
        self.assertNotEqual(self.events()[0]["after"], "sold")

    def test_older_observations_cannot_regress_independent_fields(self):
        self.baseline()
        self.change("b", T2, "PENDING", None)
        self.change("c", T1, "SOLD", 395000)
        events = self.events()
        self.assertEqual(len(events), 2)
        self.assertEqual({event["after"] for event in events}, {"pending", 395000})
        self.change("d", T3, "SOLD", 390000)
        self.assertEqual(len(self.events()), 4)

    def test_equal_timestamp_conflict_does_not_flap(self):
        self.baseline()
        self.change("b", T1, "PENDING", 390000)
        self.change("c", T1, "SOLD", 385000)
        self.assertEqual(len(self.events()), 2)

    def test_late_pre_enable_history_updates_baseline_silently(self):
        self.store.sync([PROP], [observation("a", T0)], now=T2)
        self.store.sync([PROP], [observation("b", T1, "PENDING", 390000)], now=T3)
        self.assertEqual(self.events(), [])

    def test_removal_cancels_outbox_and_readd_gets_fresh_epoch(self):
        self.baseline()
        self.change()
        self.store.queue_email("buyer@example.test", now=T1)
        result = self.store.sync([], [], now=T2)
        self.assertEqual(result["cancelled"], 2)
        self.assertIsNone(self.store.claim_email(now=T2))
        self.assertEqual(len(self.events()), 2)
        self.store.sync([PROP], [observation("c", T3, "SOLD", 380000)], now=T3)
        self.assertEqual(len(self.events()), 2)
        self.change("d", T4, "FOR_SALE", 390000)
        self.assertEqual(len(self.events()), 4)
        self.assertEqual(self.store.queue_email("buyer@example.test", now=T4)["queued"], 2)

    def test_ambiguous_listing_identity_and_address_fail_closed(self):
        other = {**PROP, "id": "other"}
        result = self.store.sync([PROP, other], [observation()], now=T0)
        self.assertEqual(result["ambiguous"], 1)
        self.assertEqual(result["health"]["observed_property_count"], 0)
        other["listingId"] = "redfin-200"
        result = self.store.sync([PROP, other], [observation(listing_id="")], now=T1)
        self.assertEqual(result["ambiguous"], 1)
        self.assertEqual(self.events(), [])

    def test_listing_id_precedes_address_and_address_requires_all_parts_and_unit(self):
        self.store.sync([PROP], [observation(address="Wrong address", city="Wrong")], now=T0)
        self.assertEqual(self.store.notifications()["health"]["observed_property_count"], 1)
        result = self.store.sync([PROP], [observation("no-unit", T1, listing_id="", address="1 Example Rd"),
                                         observation("no-zip", T1, listing_id="", postal_code=""),
                                         observation("yes", T1, listing_id="", address=" 1 EXAMPLE RD apt 2 ")], now=T1)
        self.assertEqual((result["matched"], result["unmatched"]), (1, 2))

    def test_sources_have_independent_baselines_no_cross_source_flap(self):
        self.baseline()
        self.store.sync([PROP], [observation("redfin-a", T1, "SOLD", 380000, source="redfin", listing_id="")], now=T1)
        self.assertEqual(self.events(), [])
        self.change("zillow-b", T2, "For sale", 400000)
        self.assertEqual(self.events(), [])
        self.assertEqual(len(self.store.notifications()["health"]["sources"]), 2)
        self.assertEqual(self.store.notifications()["health"]["status_conflict_count"], 1)

    def test_read_state_survives_reopen_and_listing_index_rebuild(self):
        self.baseline()
        self.change()
        first_id = self.events()[0]["id"]
        self.assertEqual(self.store.mark_read([first_id], now=T1)["unread_count"], 1)
        unrelated = Path(self.tmp.name) / "listings.sqlite3"
        unrelated.write_text("fake rebuildable index")
        unrelated.unlink()
        reopened = MonitorStore(self.path)
        self.assertEqual(reopened.notifications()["unread_count"], 1)
        self.assertEqual(reopened.mark_read(all_read=True, now=T2)["updated"], 1)
        self.assertEqual(MonitorStore(self.path).notifications()["unread_count"], 0)

    def test_invalid_dates_future_dates_and_prices_are_not_events(self):
        self.baseline()
        for index, fields in enumerate((
                {"observed_at": "invalid"}, {"observed_at": "2026-10-18T11:00:00"},
                {"observed_at": T4}, {"price": float("nan"), "status": None},
                {"price": float("inf"), "status": None}, {"price": -1, "status": None},
                {"price": True, "status": None})):
            self.store.sync([PROP], [observation(str(index), T1, **fields)], now=T1)
        self.assertEqual(self.events(), [])

    def test_input_validation_rolls_back_without_untracking(self):
        self.baseline()
        with self.assertRaises(ValueError):
            self.store.sync([PROP, PROP], [], now=T1)
        self.assertEqual(self.store.notifications()["health"]["tracked_count"], 1)
        with self.assertRaises(ValueError):
            self.store.mark_read(ids=["1"])
        with self.assertRaises(ValueError):
            self.store.notifications(limit=501)


class OutboxTests(MonitorFixture):
    def seed_outbox(self):
        self.baseline()
        self.change()
        return self.store.queue_email("buyer@example.test", now=T1)

    def test_queue_idempotence_enable_watermark_and_recipient_privacy(self):
        self.baseline()
        self.change()
        watermark = self.store.notifications()["latest_event_id"]
        self.assertEqual(self.store.queue_email("buyer@example.test", after_event_id=watermark, now=T1)["queued"], 0)
        self.change("c", T2, "SOLD", 390000)
        self.assertEqual(self.store.queue_email("buyer@example.test", after_event_id=watermark, now=T2)["queued"], 1)
        self.assertEqual(self.store.queue_email("BUYER@example.test", after_event_id=watermark, now=T2)["queued"], 0)
        self.assertNotIn("buyer@example.test", json.dumps(self.store.notifications()))
        self.assertNotIn("recipient", json.dumps(self.store.notifications()))
        claim = self.store.claim_email(now=T2)
        self.assertEqual(claim["recipient"], "buyer@example.test")
        self.assertEqual(claim["event"]["after"], "sold")
        self.assertEqual(self.store.email_status()["sending"], 1)

    def test_definite_transient_failure_waits_then_retries_with_same_message_id(self):
        self.seed_outbox()
        first = self.store.claim_email(now=T1)
        self.store.finish_email(first["id"], "failed", error="Transient transport failure", retry_at=T3,
                                now=T1, claim_token=first["claim_token"])
        # Another pending event may send; the failed event must wait until its retry time.
        second = self.store.claim_email(now=T2)
        self.assertNotEqual(second["id"], first["id"])
        self.store.finish_email(second["id"], "sent", receipt="provider-2", now=T2)
        self.assertIsNone(self.store.claim_email(now=T2))
        retry = self.store.claim_email(now=T3)
        self.assertEqual(retry["id"], first["id"])
        self.assertEqual(retry["message_id"], first["message_id"])
        self.assertEqual(retry["attempts"], 2)
        with self.assertRaises(ValueError):
            self.store.finish_email(retry["id"], "sent", now=T3, claim_token=first["claim_token"])
        self.store.finish_email(retry["id"], "sent", receipt="provider-1", now=T3,
                                claim_token=retry["claim_token"])
        self.assertEqual(self.store.email_status()["sent"], 2)

    def test_uncertain_and_interrupted_sends_never_auto_retry(self):
        self.seed_outbox()
        first = self.store.claim_email(now=T1)
        self.store.finish_email(first["id"], "uncertain", error="Response lost after DATA", now=T1)
        with self.assertRaises(ValueError):
            self.store.retry_email(first["id"], now=T2)
        self.store.claim_email(now=T2)
        self.assertEqual(self.store.recover_sending(now=T3)["uncertain"], 1)
        self.assertIsNone(self.store.claim_email(now=T4))
        self.assertEqual(self.store.email_status()["uncertain"], 2)
        self.assertEqual(MonitorStore(self.path).email_status()["uncertain"], 2)

    def test_permanent_failure_requires_explicit_retry(self):
        self.seed_outbox()
        first = self.store.claim_email(now=T1)
        self.store.finish_email(first["id"], "failed", error="Recipient rejected", now=T1)
        second = self.store.claim_email(now=T2)
        self.store.finish_email(second["id"], "sent", now=T2)
        self.assertIsNone(self.store.claim_email(now=T3))
        self.store.retry_email(first["id"], now=T3)
        self.assertEqual(self.store.claim_email(now=T4)["id"], first["id"])

    def test_removed_failed_delivery_cannot_retry(self):
        self.seed_outbox()
        first = self.store.claim_email(now=T1)
        self.store.finish_email(first["id"], "failed", now=T1)
        self.store.sync([], [], now=T2)
        with self.assertRaises(ValueError):
            self.store.retry_email(first["id"], now=T3)
        self.assertEqual(self.store.email_status()["cancelled"], 2)

    def test_bad_header_recipient_rejected(self):
        for value in ("a@example.test\nBcc: b@example.test", "One <a@example.test>", "a@example.test,b@example.test", ""):
            with self.assertRaises(ValueError):
                self.store.queue_email(value)

    def test_disable_cancels_unsent_but_preserves_uncertain_evidence(self):
        self.seed_outbox()
        first = self.store.claim_email(now=T1)
        self.store.finish_email(first["id"], "uncertain", now=T1)
        self.assertEqual(self.store.cancel_email(now=T2)["cancelled"], 1)
        self.assertEqual(self.store.email_status()["uncertain"], 1)
        self.assertIsNone(self.store.claim_email(now=T3))


class StatusTests(unittest.TestCase):
    def test_exact_labels_and_source_specific_statuses(self):
        self.assertEqual(normalize_status("PENDING_CONTINGENT", "zillow"), "contingent")
        self.assertEqual(normalize_status("RECENTLY_SOLD", "zillow"), "sold")
        self.assertEqual(normalize_status("Active Under Contract", "redfin"), "contingent")
        self.assertEqual(normalize_status("Off market", "redfin"), "off_market")
        for value in ("Not sold", "sold?", "Last sold price", "404", "OTHER", None):
            self.assertIsNone(normalize_status(value, "zillow"))


if __name__ == "__main__":
    unittest.main()
