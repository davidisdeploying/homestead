import assert from "node:assert/strict";
import test from "node:test";
import { trackedListingRecords } from "./property_map.mjs";

const oldCapture = { listing_id: "old-home", fields: { latitude: 32.9, longitude: -96.9 } };
const newCapture = { listing_id: "new-home", fields: { latitude: 33.0, longitude: -96.8 } };

test("deleting a property removes its map record while its capture remains archived", () => {
  const captures = [oldCapture, newCapture];
  const tracked = [{ id: "p1", listingId: "old-home" }, { id: "p2", listingId: "new-home" }];
  assert.deepEqual(trackedListingRecords(tracked, captures), captures);
  assert.deepEqual(trackedListingRecords(tracked.filter((p) => p.id !== "p1"), captures), [newCapture]);
  assert.equal(captures.length, 2);
});

test("a fresh tracking list has no map records even when old captures exist", () => {
  assert.deepEqual(trackedListingRecords([], [oldCapture]), []);
});

test("manually added properties and missing captures do not expose unrelated archives", () => {
  assert.deepEqual(trackedListingRecords([{ id: "manual" }, { id: "p3", listingId: "missing" }], [oldCapture]), []);
});
