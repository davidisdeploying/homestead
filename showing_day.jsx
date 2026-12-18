import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
const asking = value => Number(value)>0 ? new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Number(value)) : 'Price not recorded';
import { GlassIcon } from './glass.jsx';
import { applyObservedPrices, propertyCoordinates } from './property_workspace_logic.mjs';
import { changeShowingDate, exportProblems, moveShowingStop, nextWeekendDate, normalizeShowingDay, routeLinks, safeListingUrl, showingDateLabel, showingRequest, showingStops, SHOWING_STATUSES } from './showing_day_logic.mjs';

export default function ShowingDay({ state, persist, listingRecords, onClose, monitorData }) {
  const properties = useMemo(() => applyObservedPrices(state.properties, monitorData?.prices), [state.properties, monitorData?.prices]);
  const [draft, setDraft] = useState(() => normalizeShowingDay(state.showingDay, properties));
  const [saved, setSaved] = useState(() => JSON.stringify(normalizeShowingDay(state.showingDay, properties)));
  const [message, setMessage] = useState(''); const [saving, setSaving] = useState(false);
  const [pendingDate, setPendingDate] = useState(null); const [showPreview, setShowPreview] = useState(false);
  const [removed, setRemoved] = useState(false); const [closing, setClosing] = useState(false);
  const node = useRef(null); const dragged = useRef(null);
  const plan = useMemo(() => normalizeShowingDay(draft, properties), [draft, properties]);
  const dirty = JSON.stringify(plan) !== saved;
  const stops = showingStops(plan, properties); const problems = exportProblems(plan, properties);
  const request = showingRequest(plan, properties); const routes = routeLinks(plan, properties, listingRecords);
  const update = patch => { setDraft(d => ({ ...d, ...patch })); setMessage(''); };
  const close = () => dirty ? setClosing(true) : onClose();
  useEffect(() => {
    if (draft.stops.some(s => !properties.some(p => p.id === s.propertyId))) { setDraft(d => normalizeShowingDay(d, properties)); setRemoved(true); }
  }, [properties]);
  useEffect(() => {
    const prior = document.activeElement; node.current?.querySelector('button')?.focus();
    return () => prior?.isConnected && prior.focus({ preventScroll: true });
  }, []);
  const keydown = event => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
    if (event.key !== 'Tab') return;
    const items = [...node.current.querySelectorAll('button:not(:disabled),a[href],input,select,textarea')].filter(el => el.getClientRects().length);
    if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus(); }
    else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus(); }
  };
  const toggle = id => update({ stops: plan.stops.some(s => s.propertyId === id) ? plan.stops.filter(s => s.propertyId !== id) : [...plan.stops, { propertyId: id, status: 'planned', confirmedTime: '', notes: '', duration: '' }] });
  const stopChange = (id, patch) => update({ stops: plan.stops.map(s => s.propertyId === id ? { ...s, ...patch, ...(patch.status && patch.status !== 'confirmed' ? { confirmedTime: '' } : {}) } : s) });
  const dateChange = date => {
    if (date === plan.date) return;
    if (plan.stops.some(s => s.status !== 'planned' || s.confirmedTime)) setPendingDate(date);
    else setDraft(d => changeShowingDate(d, date));
  };
  const save = async () => {
    setSaving(true); setMessage('');
    const ok = await persist({ ...state, showingDay: plan }); setSaving(false);
    if (ok) { setSaved(JSON.stringify(plan)); setMessage('Showing day saved.'); }
    else { setShowPreview(true); setMessage('Your plan was not saved. Select and copy your draft below before reloading if another device changed Homestead.'); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(request); setMessage('Request copied. Paste it into your message to your agent.'); } catch { setShowPreview(true); setMessage('Select and copy the request below.'); } };
  const share = async () => { try { await navigator.share({ title: 'Home showing request', text: request }); setMessage('Share sheet closed. Update request status yourself after sending.'); } catch (error) { if (error.name !== 'AbortError') { setShowPreview(true); setMessage('Sharing is unavailable here. Copy the request instead.'); } } };
  return <div className="glass-dialog-backdrop showing-backdrop"><section ref={node} className="showing-planner glass-surface" role="dialog" aria-modal="true" aria-labelledby="showing-heading" onKeyDown={keydown}>
    <header className="showing-header"><div><div className="glass-eyebrow">Make a day of it</div><h2 id="showing-heading">Showing day</h2><p>Select your homes. Let your agent arrange the showings.</p></div><button className="glass-circle" aria-label="Close showing day" onClick={close}><GlassIcon name="close"/></button></header>
    {closing && <div className="showing-notice" role="alert">You have unsaved changes. <button className="glass-text-button" onClick={() => setClosing(false)}>Keep editing</button><button className="glass-text-button destructive" onClick={onClose}>Discard draft and close</button></div>}
    <div className="showing-scroll">
      <div className="showing-date-grid"><label className="hs-field"><span className="hs-field-lab">Showing date</span><input type="date" className="hs-in" value={plan.date} onChange={e => dateChange(e.target.value)}/></label><label className="hs-field"><span className="hs-field-lab">Preferred time window · Central</span><input className="hs-in" placeholder="For example, 10 AM–3 PM" maxLength={160} value={plan.preferredWindow} onChange={e => update({ preferredWindow: e.target.value })}/></label></div>
      <div className="showing-shortcuts">{[[6, 'Saturday'], [0, 'Sunday']].map(([day, name]) => { const date = nextWeekendDate(day); return <button className="hs-btn ghost" key={day} onClick={() => dateChange(date)}>Next {name}<small>{showingDateLabel(date).split(', ').slice(1).join(', ')}</small></button>; })}</div>
      {pendingDate !== null && <div className="showing-notice" role="alert">Changing the day clears requested/confirmed statuses and appointment times.<div><button className="hs-btn" onClick={() => { setDraft(d => changeShowingDate(d, pendingDate)); setPendingDate(null); }}>Change date and reset appointments</button><button className="glass-text-button" onClick={() => setPendingDate(null)}>Keep current date</button></div></div>}
      <div className="showing-columns"><div><h3>Choose tracked homes <span className="glass-count">{plan.stops.length}</span></h3><p className="hs-note">Your selection stays when you filter the property list.</p>{!properties.length && <p className="showing-notice">Add or capture a property first. Only homes you currently track can enter a showing day.</p>}<div className="showing-home-choices">{properties.map(p => <label className="showing-home-choice" key={p.id}><input type="checkbox" checked={plan.stops.some(s => s.propertyId === p.id)} onChange={() => toggle(p.id)}/><span><strong>{p.address || 'Address missing'}</strong><small>{p.city || 'City not recorded'} · {asking(p.price)}</small></span></label>)}</div></div>
      <div><h3>Your preferred order</h3><p className="hs-note">Drag stops or use the arrows. Times are unconfirmed until you record confirmation.</p>{removed && <p className="showing-notice" role="status">An untracked home was removed from this draft.</p>}
      {!stops.length && <p className="showing-empty">Choose a few homes to start your day.</p>}
      <ol className="showing-stops">{stops.map((s, i) => {
        const p = s.property; const located = propertyCoordinates(p, listingRecords.find(l => l.listing_id === p.listingId));
        const links = routeLinks({ ...plan, stops: [s] }, properties, listingRecords);
        return <li key={s.propertyId} className="showing-stop" draggable onDragStart={e => { dragged.current = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (dragged.current !== null) update({ stops: moveShowingStop(plan.stops, dragged.current, i) }); dragged.current = null; }} onDragEnd={() => dragged.current = null}>
          <div className="showing-stop-heading"><span className="showing-number">{s.status === 'unavailable' ? '—' : stops.slice(0, i + 1).filter(stop => stop.status !== 'unavailable').length}</span><div><strong>{p.address || 'Address missing'}</strong><small>{p.city} · {asking(p.price)}</small></div><div className="showing-order-buttons"><button aria-label={`Move ${p.address} up`} disabled={i === 0} onClick={() => update({ stops: moveShowingStop(plan.stops, i, i - 1) })}>↑</button><button aria-label={`Move ${p.address} down`} disabled={i === stops.length - 1} onClick={() => update({ stops: moveShowingStop(plan.stops, i, i + 1) })}>↓</button><button aria-label={`Remove ${p.address} from showing day`} onClick={() => toggle(s.propertyId)}>×</button></div></div>
          {(monitorData?.subscriptions || []).filter(item => item.property_id === p.id && ["pending","contingent","sold","off_market","withdrawn","expired"].includes(item.status)).map(item => <p className="hs-flag" key={item.source}>Source reports {item.status.replaceAll("_"," ")} — reconfirm availability with your agent. Your appointment status is unchanged.</p>)}
          {!located && <p className="hs-note">Location needs confirmation · included in your list, no map pin.</p>}
          <div className="showing-stop-fields"><label><span className="hs-field-lab">Appointment status</span><select className="hs-sel" value={s.status} disabled={!plan.date} onChange={e => stopChange(s.propertyId, { status: e.target.value })}>{SHOWING_STATUSES.map(status => <option key={status} value={status}>{({ planned: 'Proposed · unconfirmed', requested: 'Requested · unconfirmed', confirmed: 'Confirmed by agent', unavailable: 'Unavailable · omit from request' })[status]}</option>)}</select></label>{s.status === 'confirmed' && <label><span className="hs-field-lab">Confirmed time · Central</span><input type="time" className="hs-in" value={s.confirmedTime} onChange={e => stopChange(s.propertyId, { confirmedTime: e.target.value })}/></label>}<label><span className="hs-field-lab">Preferred visit · minutes</span><select className="hs-sel" value={s.duration} onChange={e => stopChange(s.propertyId, { duration: e.target.value })}><option value="">Optional</option>{[15,20,30,45,60,90,120,180].map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}</select></label></div>
          <label><span className="hs-field-lab">Questions / notes to include</span><textarea className="hs-in" rows={2} maxLength={2000} value={s.notes} onChange={e => stopChange(s.propertyId, { notes: e.target.value })}/></label>
          <div className="showing-links">{safeListingUrl(p.sourceUrl) && <a href={safeListingUrl(p.sourceUrl)} target="_blank" rel="noreferrer">Listing ↗</a>}{links.apple && <a href={links.apple} target="_blank" rel="noreferrer">Apple Maps ↗</a>}{links.google && <a href={links.google} target="_blank" rel="noreferrer">Google Maps ↗</a>}</div>
        </li>;
      })}</ol></div></div>
      <label className="hs-field"><span className="hs-field-lab">Day notes to include</span><textarea className="hs-in" rows={2} maxLength={2000} value={plan.notes} placeholder="Anything your agent should know about this outing" onChange={e => update({ notes: e.target.value })}/></label>
      <section className="showing-handoff"><h3>Ready for your agent</h3><p className="hs-note">A request, with only the homes and notes chosen here. Your agent confirms availability and appointments. Unavailable homes are left out.</p>{problems.length > 0 && <p className="showing-notice">{problems.join(' ')}</p>}{dirty && <p className="hs-note">Save your changes before copying, sharing or printing.</p>}<div className="showing-actions"><button className="hs-btn ghost" disabled={!!problems.length} onClick={() => setShowPreview(!showPreview)}>{showPreview ? 'Hide request preview' : 'Preview request'}</button><button className="hs-btn" disabled={dirty || !!problems.length || saving} onClick={copy}>Copy request</button>{typeof navigator.share === 'function' && <button className="hs-btn ghost" disabled={dirty || !!problems.length || saving} onClick={share}>Share request</button>}<button className="hs-btn ghost" disabled={dirty || !!problems.length || saving} onClick={() => window.print()}>Print / Save PDF</button></div>{showPreview && request && <label><span className="hs-field-lab">Agent request · select to copy</span><textarea className="hs-in showing-request" readOnly value={request}/></label>}
      <div className="showing-links">{routes.apple && <a href={routes.apple} target="_blank" rel="noreferrer">Open day in Apple Maps ↗</a>}{routes.google && <a href={routes.google} target="_blank" rel="noreferrer">Open day in Google Maps ↗</a>}</div><p className="hs-note">Map apps choose the starting location. Order is your preference; travel times are not calculated here. {stops.filter(s => s.status !== 'unavailable').length > 4 && 'For more than four homes, use the individual Google Maps links.'}</p></section>
    </div><footer className="showing-footer"><span role="status">{message || (dirty ? 'Unsaved changes' : 'Saved plan · appointments are recorded manually')}</span><button className="hs-btn" disabled={saving || !dirty || pendingDate !== null} onClick={save}>{saving ? 'Saving…' : 'Save showing day'}</button></footer>
    {createPortal(<div className="showing-print"><h1>Home showing request</h1><pre>{request}</pre></div>, document.body)}
  </section></div>;
}
