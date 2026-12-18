import { propertyCoordinates } from './property_workspace_logic.mjs';

const text = (value, max = 2000) => typeof value === 'string' ? value.slice(0, max) : '';
export const SHOWING_STATUSES = ['planned', 'requested', 'confirmed', 'unavailable'];
export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value && Number(value.slice(0, 4)) >= 2000;
}
export function normalizeShowingDay(raw, properties = []) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const active = new Set(properties.map(p => p.id)); const seen = new Set();
  const date = validDate(source.date) ? source.date : '';
  return { version: 1, date, timeZone: 'America/Chicago', preferredWindow: text(source.preferredWindow, 160), notes: text(source.notes),
    stops: (Array.isArray(source.stops) ? source.stops : []).filter(s => s && active.has(s.propertyId) && !seen.has(s.propertyId) && seen.add(s.propertyId)).map(s => {
      const status = date && SHOWING_STATUSES.includes(s.status) ? s.status : 'planned';
      return { propertyId: s.propertyId, status, confirmedTime: status === 'confirmed' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.confirmedTime || '') ? s.confirmedTime : '', notes: text(s.notes), duration: Number.isInteger(Number(s.duration)) && Number(s.duration) >= 5 && Number(s.duration) <= 180 ? String(Number(s.duration)) : '' };
    }) };
}
export function changeShowingDate(plan, date) {
  return { ...plan, date, stops: plan.stops.map(s => ({ ...s, status: 'planned', confirmedTime: '' })) };
}
export function nextWeekendDate(weekday, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = name => parts.find(p => p.type === name).value;
  const day = new Date(`${part('year')}-${part('month')}-${part('day')}T12:00:00Z`);
  const delta = (weekday - day.getUTCDay() + 7) % 7 || 7;
  day.setUTCDate(day.getUTCDate() + delta); return day.toISOString().slice(0, 10);
}
export function showingDateLabel(date) {
  return validDate(date) ? new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)) : 'Choose a date';
}
export function safeListingUrl(value) {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; } catch { return ''; }
}
export function showingStops(plan, properties) {
  const normalized = normalizeShowingDay(plan, properties);
  return normalized.stops.map(stop => ({ ...stop, property: properties.find(p => p.id === stop.propertyId) }));
}
export function exportProblems(plan, properties) {
  const stops = showingStops(plan, properties).filter(s => s.status !== 'unavailable');
  return [...(!validDate(plan.date) ? ['Choose a valid showing date.'] : []), ...(!stops.length ? ['Select at least one available home.'] : []),
    ...(stops.some(s => !String(s.property.address || '').trim()) ? ['Add the missing property address before sharing.'] : [])];
}
export function showingRequest(plan, properties) {
  if (exportProblems(plan, properties).length) return '';
  const stops = showingStops(plan, properties).filter(s => s.status !== 'unavailable');
  const lines = [`Home showing request — ${showingDateLabel(plan.date)}`, 'All times: Central (America/Chicago).',
    ...(plan.preferredWindow.trim() ? [`Preferred window: ${plan.preferredWindow.trim()}`] : []), '',
    'Could you arrange showings for these homes on this day? This is our preferred order; please confirm availability, appointment times, and any changes to the order.', '',
    ...stops.flatMap((s, i) => [`${i + 1}. ${[s.property.address, s.property.city].filter(Boolean).join(', ')}`,
      `   ${s.status === 'confirmed' ? `Confirmed${s.confirmedTime ? ` at ${s.confirmedTime} Central` : ' — time to be confirmed'}` : s.status === 'requested' ? 'Requested — appointment unconfirmed' : 'Proposed — appointment unconfirmed'}`,
      ...(s.duration ? [`   Preferred viewing duration: ${s.duration} minutes`] : []),
      ...(safeListingUrl(s.property.sourceUrl) ? [`   Listing: ${safeListingUrl(s.property.sourceUrl)}`] : []),
      ...(s.notes.trim() ? [`   Questions / notes: ${s.notes.trim()}`] : []), '']),
    ...(plan.notes.trim() ? [`Day notes: ${plan.notes.trim()}`, ''] : []),
    'Please let us know which homes are available and the confirmed schedule. Thank you!'];
  return lines.join('\n');
}
export function routeLinks(plan, properties, listings = []) {
  const stops = showingStops(plan, properties).filter(s => s.status !== 'unavailable');
  const places = stops.map(s => {
    const coords = propertyCoordinates(s.property, listings.find(l => l.listing_id === s.property.listingId));
    return coords ? coords.join(',') : [s.property.address, s.property.city].filter(Boolean).join(', ');
  });
  if (!places.length || places.some(p => !p.trim())) return { apple: '', google: '' };
  const apple = new URL('https://maps.apple.com/directions'); apple.searchParams.set('mode', 'driving');
  places.slice(0, -1).forEach(p => apple.searchParams.append('waypoint', p)); apple.searchParams.set('destination', places.at(-1));
  const google = new URL('https://www.google.com/maps/dir/'); google.searchParams.set('api', '1'); google.searchParams.set('travelmode', 'driving'); google.searchParams.set('destination', places.at(-1));
  if (places.length > 1) google.searchParams.set('waypoints', places.slice(0, -1).join('|'));
  return { apple: apple.href.length <= 2048 ? apple.href : '', google: places.length <= 4 && google.href.length <= 2048 ? google.href : '' };
}
export function moveShowingStop(stops, from, to) {
  if (from < 0 || to < 0 || from >= stops.length || to >= stops.length) return stops;
  const next = [...stops]; next.splice(to, 0, next.splice(from, 1)[0]); return next;
}
