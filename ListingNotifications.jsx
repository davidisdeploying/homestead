import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { GlassIcon } from "./glass.jsx";

const words = (value) => typeof value === "string" ? value : "";
const key = (value) => typeof value === "string" || typeof value === "number" ? String(value) : "";
const label = (value) => words(value).replace(/[_-]/g, " ");
const when = (value) => {
  if (!value || !Number.isFinite(new Date(value).getTime())) return "Time unavailable";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZoneName: undefined }).format(new Date(value));
};

/** Public transport fields only: never render arbitrary payload objects or recipient data. */
export function normalizeNotifications(payload) {
  const input = payload && typeof payload === "object" ? payload : {};
  const events = (Array.isArray(input.events) ? input.events : []).filter((event) => event && key(event.id)).map((event) => ({
    id: key(event.id), property_id: key(event.property_id), address: words(event.address), city: words(event.city),
    kind: words(event.kind), before: event.before, after: event.after,
    source: typeof event.source === "object" ? words(event.source?.name) : words(event.source),
    observed_at: words(event.observed_at), read_at: words(event.read_at),
  })).sort((a, b) => (Date.parse(b.observed_at) || 0) - (Date.parse(a.observed_at) || 0));
  const subscriptions = (Array.isArray(input.subscriptions) ? input.subscriptions : []).filter(Boolean).map((item) => ({
    property_id: key(item.property_id), address: words(item.address), source: words(item.source),
    last_observed_at: words(item.last_observed_at), status: words(item.status),
    coverage: words(item.coverage), message: words(item.message),
  }));
  const prices = Object.fromEntries(Object.entries(input.prices || {}).filter(([id, item]) => key(id) && item && typeof item === "object").map(([id, item]) => [id, {
    price: typeof item.price === "number" && Number.isFinite(item.price) && item.price > 0 ? item.price : null,
    source: words(item.source), observed_at: words(item.observed_at), conflict: item.conflict === true,
  }]));
  return { events, subscriptions, prices,
    unread_count: Number.isSafeInteger(input.unread_count) && input.unread_count >= 0 ? input.unread_count : events.filter((event) => !event.read_at).length,
    delivery: { configured: input.delivery?.configured === true, enabled: input.delivery?.enabled === true, state: words(input.delivery?.state), message: words(input.delivery?.message) },
  };
}

function valueText(value, kind) {
  let simple = value;
  if (value && typeof value === "object") simple = kind.includes("price") ? value.price : value.status ?? value.value ?? value.label;
  if (simple == null || simple === "") return "Unknown";
  if (kind.includes("price")) {
    const numeric = typeof simple === "number" ? simple : Number(String(simple).replace(/[$,]/g, ""));
    return Number.isFinite(numeric) && numeric > 0 ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(numeric) : "Unknown";
  }
  return typeof simple === "string" || typeof simple === "number" ? label(String(simple)) : "Unknown";
}

function eventTitle(kind) {
  if (kind.includes("price")) return "Asking price changed";
  if (["relisted", "relisting", "back_on_market", "returned_to_market"].includes(kind)) return "Returned to market";
  if (kind.includes("status")) return "Listing status changed";
  return label(kind) || "Listing update";
}

async function requestJSON(url, options = {}) {
  const response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? "Sign in again to load listing updates." : "Listing updates could not be loaded. Try again.");
  if (response.status === 204) return null;
  return response.json();
}

/** onOpenProperty receives a property ID; navigation never changes tracking or showing state. */
export function ListingNotifications({ properties = [], onOpenProperty, onUpdate }) {
  const [data, setData] = useState(() => normalizeNotifications(null));
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dialog = useRef(null), trigger = useRef(null), active = useRef(true), sequence = useRef(0);
  const titleId = useId(), descriptionId = useId();
  const propertyIds = new Set(properties.map((property) => key(property.id)));

  const reload = useCallback(async () => {
    const current = ++sequence.current;
    if (active.current) setLoading(true);
    try {
      const payload = await requestJSON("/api/notifications");
      if (active.current && current === sequence.current) { setData(normalizeNotifications(payload)); onUpdate?.(normalizeNotifications(payload)); setLoaded(true); setError(""); }
      return true;
    } catch (failure) {
      if (active.current && current === sequence.current) setError(failure.message || "Listing updates could not be loaded.");
      return false;
    } finally { if (active.current && current === sequence.current) setLoading(false); }
  }, []);

  useEffect(() => {
    active.current = true;
    reload();
    const onVisible = () => { if (document.visibilityState === "visible") reload(); };
    document.addEventListener("visibilitychange", onVisible);
    // Refresh inbox metadata only. GET never initiates a listing-source check or email.
    const timer = window.setInterval(onVisible, 60000);
    return () => { active.current = false; sequence.current++; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [reload]);

  useEffect(() => {
    if (!open || !dialog.current) return;
    dialog.current.showModal();
    // Native modal dialogs provide focus containment and background inertness.
    return () => { if (dialog.current?.open) dialog.current.close(); };
  }, [open]);

  const close = () => { if (dialog.current?.open) dialog.current.close(); setOpen(false); trigger.current?.focus(); };
  const act = async (action, body) => {
    if (busy) return;
    setBusy(action); setError(""); setNotice("");
    try {
      await requestJSON(action === "check" ? "/api/monitor/check" : action === "email" ? "/api/monitor/email" : "/api/notifications/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const refreshed = await reload();
      if (active.current && refreshed) setNotice(action === "check" ? "Available observations refreshed. Source coverage is shown below." : action === "email" ? "Email preference saved." : "Read status saved.");
    } catch (failure) { if (active.current) setError(failure.message || "The update could not be saved. Try again."); }
    finally { if (active.current) setBusy(""); }
  };
  const openProperty = (id) => { if (onOpenProperty && propertyIds.has(id)) { close(); onOpenProperty(id); } };
  const connected = data.subscriptions.some((item) => item.last_observed_at);
  const allRead = data.unread_count === 0;

  return <>
    <button ref={trigger} className="hs-monitor-trigger" type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => { setOpen(true); setNotice(""); reload(); }}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
      <span>Listing updates</span>
      {data.unread_count > 0 && <span className="hs-monitor-count" aria-label={`${data.unread_count} unread updates`}>{data.unread_count > 99 ? "99+" : data.unread_count}</span>}
      {error && !open && <span className="hs-monitor-alert" aria-label="Updates need attention">!</span>}
    </button>
    {open && <dialog ref={dialog} className="hs-monitor-dialog" aria-labelledby={titleId} aria-describedby={descriptionId} onCancel={(event) => { event.preventDefault(); close(); }} onClose={() => { if (open) close(); }}>
      <div className="hs-monitor-head"><div><h2 id={titleId}>Listing updates</h2><p id={descriptionId}>Source-reported changes for your tracked homes.</p></div><button className="hs-monitor-icon" type="button" aria-label="Close listing updates" autoFocus onClick={close}><GlassIcon name="close"/></button></div>
      <div className="hs-monitor-toolbar"><button type="button" disabled={Boolean(busy) || loading} onClick={() => act("check", {})}>{busy === "check" ? "Refreshing…" : "Refresh observations"}</button><button type="button" disabled={!loaded || allRead || Boolean(busy)} onClick={() => act("read", { all: true })}>Mark all read</button></div>
      <div className="hs-monitor-live" role="status" aria-live="polite">{loading ? "Loading updates…" : notice}</div>
      {error && <div className="hs-monitor-warning" role="alert"><p>{error}</p><button type="button" disabled={loading || Boolean(busy)} onClick={reload}>Retry loading</button></div>}
      <div className="hs-monitor-scroll">
        {loaded && <section className={`hs-monitor-delivery ${!data.delivery.configured || !data.delivery.enabled ? "needs-attention" : ""}`} aria-label="Email delivery">
          <strong>{!data.delivery.configured ? "Email setup required" : !data.delivery.enabled ? "Email alerts paused" : ["failed","error","uncertain"].includes(data.delivery.state) ? "Email delivery needs attention" : "Email alerts enabled"}</strong>
          <p>{data.delivery.message || (!data.delivery.configured ? "Email alerts are not connected. Updates remain available here." : !data.delivery.enabled ? "Updates remain available here while email is paused." : "Delivery uses the configured alert preferences.")}</p>
          {data.delivery.configured && <button type="button" disabled={Boolean(busy)} onClick={() => act("email", {enabled: !data.delivery.enabled})}>{data.delivery.enabled ? "Pause email alerts" : "Enable email alerts"}</button>}
          {data.delivery.state && <span className="hs-monitor-meta">Delivery: {label(data.delivery.state)}</span>}
        </section>}
        <section aria-label="Update history">
          <h3>Updates {data.unread_count > 0 && <span className="hs-monitor-meta">· {data.unread_count} unread</span>}</h3>
          {loaded && data.events.length === 0 && <div className="hs-monitor-empty"><strong>{connected ? "Baseline saved. No updates yet." : "No connected listing observations yet."}</strong><p>{connected ? "The first observation is your starting point. Future meaningful changes appear here." : properties.length ? "Add a supported listing observation to establish coverage. Refreshing alone cannot connect an unsupported source." : "Track a home and add a supported listing observation to begin."}</p></div>}
          <ol className="hs-monitor-events">{data.events.map((event) => <li key={event.id} className={event.read_at ? "" : "is-unread"}>
            <div className="hs-monitor-event-title"><strong>{eventTitle(event.kind)}</strong>{!event.read_at && <span className="hs-monitor-unread">Unread</span>}</div>
            {onOpenProperty && propertyIds.has(event.property_id) ? <button className="hs-monitor-property" type="button" onClick={() => openProperty(event.property_id)}>{event.address || "Open tracked home"}{event.city ? ` · ${event.city}` : ""}</button> : <p className="hs-monitor-address">{event.address || "Previously tracked home"}{event.city ? ` · ${event.city}` : ""}</p>}
            <p className="hs-monitor-change"><span>{valueText(event.before, event.kind)}</span><span aria-label="changed to"> → </span><strong>{valueText(event.after, event.kind)}</strong></p>
            <p className="hs-monitor-meta">{event.source || "Source not recorded"} · Observed <time dateTime={event.observed_at || undefined}>{when(event.observed_at)}</time></p>
            {!event.read_at && <button type="button" className="hs-monitor-read" disabled={Boolean(busy)} onClick={() => act("read", { ids: [event.id] })}>Mark read<span className="hs-monitor-sr">: {event.address || "listing update"}, {eventTitle(event.kind)}</span></button>}
          </li>)}</ol>
        </section>
        <section className="hs-monitor-coverage" aria-label="Listing source coverage"><h3>Source coverage</h3><p className="hs-monitor-meta">Observed times use this device’s time zone. Refresh uses available source observations; it does not guarantee current market availability.</p>
          {loaded && data.subscriptions.length === 0 && <p>No listing sources connected.</p>}
          <ul>{data.subscriptions.map((item, index) => <li key={`${item.property_id}:${item.source}:${index}`}>
            <strong>{item.address || "Tracked home"}</strong><span>{item.source || "Source not connected"}{item.coverage ? ` · ${label(item.coverage)}` : ""}</span>
            {item.status && <span>Last reported status: {label(item.status)}</span>}
            <span>{item.last_observed_at ? <>Last observation: <time dateTime={item.last_observed_at}>{when(item.last_observed_at)}</time></> : "No successful observation yet"}</span>
            {item.message && <p>{item.message}</p>}
          </li>)}</ul>
        </section>
        <p className="hs-monitor-footnote">Market status changes do not confirm or cancel showings, change your purchase stage, or remove a tracked home.</p>
      </div>
    </dialog>}
  </>;
}

export default ListingNotifications;
