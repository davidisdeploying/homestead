import test from 'node:test';
import assert from 'node:assert/strict';
import { changeShowingDate, exportProblems, moveShowingStop, nextWeekendDate, normalizeShowingDay, routeLinks, showingDateLabel, showingRequest, validDate } from './showing_day_logic.mjs';
const homes = [{ id: 'a', address: 'Sample Home A', city: 'Richardson, TX', sourceUrl: 'https://example.com/a', notes: 'PRIVATE NOTE' }, { id: 'b', address: 'Sample Home B', city: 'Garland, TX', sourceUrl: 'javascript:alert(1)' }];
const plan = { date: '2026-10-24', preferredWindow: '10 AM–3 PM', notes: 'Bring questions', stops: [{ propertyId: 'a', notes: 'Ask about fencing', status: 'planned' }, { propertyId: 'b', status: 'confirmed', confirmedTime: '14:30' }] };
test('legacy defaults, active membership, duplicates and malformed IDs', () => {
  assert.equal(normalizeShowingDay(null, homes).stops.length, 0);
  const p = normalizeShowingDay({ ...plan, stops: [...plan.stops, null, { propertyId: 'a' }, { propertyId: 'orphan' }] }, homes);
  assert.deepEqual(p.stops.map(s => s.propertyId), ['a', 'b']);
  assert.deepEqual(normalizeShowingDay(p, homes.slice(1)).stops.map(s => s.propertyId), ['b']);
});
test('calendar dates validate and weekend shortcuts use Central independently of host TZ', () => {
  assert.equal(validDate('2026-02-30'), false); assert.equal(validDate('2028-02-29'), true);
  assert.equal(nextWeekendDate(6, new Date('2026-10-19T02:00:00Z')), '2026-10-24');
  assert.equal(nextWeekendDate(0, new Date('2026-10-18T13:00:00Z')), '2026-10-25');
  assert.equal(nextWeekendDate(0, new Date('2026-10-18T03:00:00Z')), '2026-10-18');
  assert.match(showingDateLabel('2026-10-24'), /^Saturday/);
});
test('date changes clear appointments while reordering preserves them', () => {
  const p = normalizeShowingDay(plan, homes);
  assert.deepEqual(changeShowingDate(p, '2026-10-25').stops.map(s => [s.status, s.confirmedTime]), [['planned', ''], ['planned', '']]);
  assert.equal(moveShowingStop(p.stops, 1, 0)[0].confirmedTime, '14:30');
});
test('request contains only intentional fields, ordered homes and honest appointment status', () => {
  const output = showingRequest(normalizeShowingDay(plan, homes), homes);
  assert.match(output, /Saturday, October 24, 2026/); assert.match(output, /1\. Sample Home A/); assert.match(output, /2\. Sample Home B/);
  assert.match(output, /Proposed — appointment unconfirmed/); assert.match(output, /Confirmed at 14:30 Central/);
  assert.match(output, /Ask about fencing/); assert.doesNotMatch(output, /PRIVATE NOTE|javascript:/);
});
test('unavailable, removed and missing-address homes cannot be exported as requested stops', () => {
  const p = { ...plan, stops: [{ propertyId: 'a', status: 'unavailable' }, { propertyId: 'b' }] };
  assert.doesNotMatch(showingRequest(p, homes), /Sample Home A/);
  assert.equal(showingRequest(p, homes.slice(0, 1)), '');
  assert.equal(exportProblems(plan, [{ ...homes[0], address: '' }, homes[1]]).length, 1);
  assert.equal(showingRequest({ ...plan, date: '' }, homes), '');
});
test('routes preserve supplied order and never disclose origin or silently truncate long plans', () => {
  const routes = routeLinks(plan, homes); const google = new URL(routes.google); const apple = new URL(routes.apple);
  assert.equal(google.searchParams.get('waypoints'), 'Sample Home A, Richardson, TX');
  assert.equal(google.searchParams.has('origin'), false); assert.equal(apple.searchParams.has('source'), false);
  assert.deepEqual(apple.searchParams.getAll('waypoint'), ['Sample Home A, Richardson, TX']);
  const many = Array.from({ length: 5 }, (_, i) => ({ id: String(i), address: `Sample ${i}` }));
  const links = routeLinks({ stops: many.map(p => ({ propertyId: p.id })) }, many);
  assert.equal(links.google, ''); assert.ok(links.apple);
});
test('invalid times and statuses cannot become false confirmations', () => {
  const p = normalizeShowingDay({ ...plan, stops: [{ propertyId: 'a', status: 'confirmed', confirmedTime: '27:99' }, { propertyId: 'b', status: 'booked' }] }, homes);
  assert.equal(p.stops[0].confirmedTime, ''); assert.equal(p.stops[1].status, 'planned');
});
