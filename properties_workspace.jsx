import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { GlassIcon } from "./glass.jsx";
import { appleMapsUrl, applyObservedPrices, filterProperties, propertyCoordinates } from "./property_workspace_logic.mjs";

import ShowingDay from "./showing_day.jsx";
import { normalizeShowingDay } from "./showing_day_logic.mjs";

const currency = (value) => Number(value) ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(value)) : "Price not recorded";
const pinPrice = (value) => Number(value) ? `$${new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(Number(value))}` : "Home";
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initialFilters = { query: "", status: "all", minPrice: "", maxPrice: "", beds: "", sort: "recent" };
const statuses = ["watching", "touring", "toured", "offer made", "under contract", "passed"];

function fitMap(map, points) {
  if (!points.length) return;
  map.fitBounds(points, { paddingTopLeft: window.innerWidth > 1000 ? [590, 90] : window.innerWidth > 760 ? [530, 90] : [60, 90], paddingBottomRight: window.innerWidth < 760 ? [60, Math.round(window.innerHeight * .6)] : [65, 70], maxZoom: 14, animate: false });
}

function trapDialogFocus(node) {
  if (!node) return;
  const previous = document.activeElement;
  const focusable = () => [...node.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')];
  (node.querySelector('input') || focusable()[0])?.focus();
  const keydown = (event) => {
    if (event.key !== 'Tab') return;
    const items = focusable(); const first = items[0]; const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  node.addEventListener('keydown', keydown);
  return () => { node.removeEventListener('keydown', keydown); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
}

function SearchMap({ properties, listings, selectedId, onSelect, mapRef, plannedIds = [] }) {
  const node = useRef(null);
  const layers = useRef(null);
  const pointsRef = useRef([]);
  const listingById = useMemo(() => new Map(listings.map((record) => [record.listing_id, record])), [listings]);
  useEffect(() => {
    const map = L.map(node.current, { zoomControl: false, scrollWheelZoom: true, attributionControl: true }).setView([32.96, -96.84], 11);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    layers.current = L.layerGroup().addTo(map); mapRef.current = map;
    const resize = new ResizeObserver(() => { map.invalidateSize(); fitMap(map, pointsRef.current); }); resize.observe(node.current);
    return () => { resize.disconnect(); mapRef.current = null; map.remove(); };
  }, [mapRef]);
  const points = useMemo(() => properties.map(property => propertyCoordinates(property, listingById.get(property.listingId))).filter(Boolean), [properties, listingById]);
  const geometry = points.map(point => point.join(",")).join(";");
  useEffect(() => {
    pointsRef.current = points;
    if (mapRef.current) fitMap(mapRef.current, points);
  }, [geometry, mapRef]);
  useEffect(() => {
    if (!layers.current) return;
    layers.current.clearLayers();
    properties.forEach((property) => {
      const coordinates = propertyCoordinates(property, listingById.get(property.listingId));
      if (!coordinates) return;
      const icon = L.divIcon({ className: "glass-marker-wrap", html: `<span class="glass-price-pin${selectedId === property.id ? " selected" : ""}">${plannedIds.includes(property.id) ? `${plannedIds.indexOf(property.id) + 1} · ` : ""}${escape(pinPrice(property.price))}</span>`, iconSize: [104, 44], iconAnchor: [52, 44] });
      L.marker(coordinates, { icon, title: `${property.address}, ${currency(property.price)}`, keyboard: true, zIndexOffset: selectedId === property.id ? 1000 : 0 }).addTo(layers.current).on("click", () => onSelect(property.id));
    });
  }, [properties, listingById, selectedId, onSelect, plannedIds]);
  useEffect(() => {
    const selected = properties.find((property) => property.id === selectedId);
    const coordinates = selected && propertyCoordinates(selected, listingById.get(selected.listingId));
    if (coordinates && mapRef.current) {
      const map = mapRef.current;
      const point = map.project(coordinates, Math.max(map.getZoom(), 14));
      const offset = window.innerWidth > 1150 ? L.point(-70, 0) : window.innerWidth < 760 ? L.point(0, window.innerHeight * .22) : L.point(70, 0);
      map.setView(map.unproject(point.add(offset), Math.max(map.getZoom(), 14)), Math.max(map.getZoom(), 14), { animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches });
    }
  }, [selectedId, listingById, mapRef]);
  return <div ref={node} className="glass-map-canvas" aria-label="Map of tracked properties" />;
}

function PropertyEditor({ property, blankProperty, onSave, onClose }) {
  const dialogRef = useRef(null);
  useEffect(() => trapDialogFocus(dialogRef.current), []);
  const [draft, setDraft] = useState({ ...blankProperty, ...property });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const change = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  const save = async (event) => {
    event.preventDefault(); if (!draft.address.trim()) return;
    setSaving(true); setError("");
    try { await onSave(draft, {priceChanged: String(draft.price ?? "") !== String(property?.price ?? "")}); onClose(); } catch { setError("Couldn't save this property. Try again."); } finally { setSaving(false); }
  };
  return <div className="glass-dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><form ref={dialogRef} className="glass-editor glass-surface" role="dialog" aria-modal="true" aria-label={property ? "Edit property" : "Add a property"} onSubmit={save}>
    <header className="glass-sheet-header"><div><div className="glass-eyebrow">Your home search</div><h2>{property ? "Edit property" : "Add a property"}</h2></div><button type="button" className="glass-circle" onClick={onClose} aria-label="Close property form"><GlassIcon name="close" /></button></header>
    <p className="hs-note">Add the facts you know. Use Homestead Capture on a Zillow or Redfin listing to bring in its location, photos, and source details.</p>
    <p className="hs-note">Prices update from listing alerts. Change this amount only when you have a newer price.</p>
    <div className="glass-edit-grid">{[["address", "Address", "text"], ["city", "City, state & ZIP", "text"], ["price", "Asking price", "number"], ["sqft", "Square feet", "number"], ["beds", "Bedrooms", "number"], ["baths", "Bathrooms", "number"], ["lotAcres", "Lot acres", "number"], ["yearBuilt", "Year built", "number"], ["hoaMonthly", "Monthly HOA", "number"], ["taxRatePct", "Tax rate %", "number"]].map(([key, label, type]) => <label className="hs-field" key={key}><span className="hs-field-lab">{label}</span><input className="hs-in" type={type} step="any" value={draft[key] ?? ""} required={key === "address"} autoFocus={key === "address"} onChange={(event) => change(key, event.target.value)} /></label>)}
    {[["status", "Status", statuses], ["fencedYard", "Fenced yard", ["unknown", "yes", "no"]], ["district", "MUD / PID", ["unknown", "none", "mud", "pid", "both"]], ["buildType", "Build", ["resale", "newbuild"]]].map(([key, label, options]) => <label className="hs-field" key={key}><span className="hs-field-lab">{label}</span><select className="hs-sel" value={draft[key]} onChange={(event) => change(key, event.target.value)}>{options.map((option) => <option value={option} key={option}>{option === "unknown" ? "Not confirmed" : option}</option>)}</select></label>)}</div>
    <label className="hs-field"><span className="hs-field-lab">Notes</span><textarea className="hs-in" rows={3} value={draft.notes} onChange={(event) => change("notes", event.target.value)} /></label>
    {error && <p className="hs-flag" role="alert">{error}</p>}<footer className="glass-editor-footer"><button type="button" className="hs-btn ghost" onClick={onClose}>Cancel</button><button className="hs-btn" disabled={saving}>{saving ? "Saving…" : "Save property"}</button></footer>
  </form></div>;
}

export default function PropertiesWorkspace({ state, persist, listingRecords, listingErr, blankProperty, renderDossier, renderLightbox, flagsFor, normalizedMedia, monitorData }) {
  const [showPlanner, setShowPlanner] = useState(false);
  const showing = useMemo(() => normalizeShowingDay(state.showingDay, state.properties), [state.showingDay, state.properties]);
  const plannedIds = useMemo(() => showing.stops.filter(s => s.status !== "unavailable").map(s => s.propertyId), [showing]);
  const [filters, setFilters] = useState(initialFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [detailTab, setDetailTab] = useState("overview");
  const [detailExpanded, setDetailExpanded] = useState(false);
  const sheetGesture = useRef({ y: 0, dragged: false });
  const [photoIndex, setPhotoIndex] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showList, setShowList] = useState(true);
  const mapRef = useRef(null);
  const helpRef = useRef(null);
  useEffect(() => showHelp ? trapDialogFocus(helpRef.current) : undefined, [showHelp]);
  const properties = useMemo(() => applyObservedPrices(state.properties, monitorData?.prices), [state.properties, monitorData?.prices]);
  const visible = useMemo(() => filterProperties(properties, filters), [properties, filters]);
  const selected = properties.find((property) => property.id === selectedId);
  const listing = selected && listingRecords.find((record) => record.listing_id === selected.listingId);
  const media = listing ? normalizedMedia(listing.fields || {}) : [];
  const photos = [...media.filter((item) => item.kind === "photo"), ...media.filter((item) => item.kind === "floor_plan")];
  const select = useCallback((id) => { setSelectedId(id); setDetailTab("overview"); setConfirmRemove(false); setDetailExpanded(false); }, []);
  useEffect(() => { const open = event => { if (state.properties.some(p => p.id === event.detail)) { setFilters(initialFilters); select(event.detail); } }; window.addEventListener("homestead-open-property", open); return () => window.removeEventListener("homestead-open-property", open); }, [state.properties, select]);
  useEffect(() => { if (selectedId && !visible.some((property) => property.id === selectedId)) setSelectedId(null); }, [visible, selectedId]);
  useEffect(() => {
    const key = (event) => { if (event.key === "Escape") { if (photoIndex !== null) setPhotoIndex(null); else if (editing) setEditing(null); else { setSelectedId(null); setShowHelp(false); } } };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [photoIndex, editing]);
  const updateFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const fit = () => {
    const points = visible.map((property) => propertyCoordinates(property, listingRecords.find((record) => record.listing_id === property.listingId))).filter(Boolean);
    if (!mapRef.current) return;
    if (points.length) mapRef.current.fitBounds(points, { paddingTopLeft: window.innerWidth > 1000 ? [570, 80] : [45, 70], paddingBottomRight: [60, window.innerWidth < 760 ? 330 : 70], maxZoom: 15, animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches });
    else mapRef.current.setView([32.96, -96.84], 11);
  };
  const saveProperty = async (draft, {priceChanged = false} = {}) => {
    const {priceObservation, ...details} = draft;
    const previous = state.properties.find(item => item.id === draft.id);
    const property = { ...details, id: draft.id || `p${Date.now()}`,
      ...(previous && !priceChanged ? {price:previous.price} : {}),
      ...(priceChanged ? {priceUpdatedAt:new Date().toISOString()} : {}) };
    const saved = await persist({ ...state, properties: draft.id ? state.properties.map((item) => item.id === draft.id ? property : item) : [property, ...state.properties] }); if (saved === false) throw new Error("Property save failed"); select(property.id);
  };
  const remove = async () => { const saved = await persist({ ...state, properties: state.properties.filter((property) => property.id !== selected.id) }); if (saved !== false) { setSelectedId(null); setConfirmRemove(false); } };
  const located = visible.filter((property) => propertyCoordinates(property, listingRecords.find((record) => record.listing_id === property.listingId))).length;
  return <section className={`glass-properties${selected ? " has-selection" : ""}${showList ? "" : " list-collapsed"}`} aria-label="Property search workspace">
    <SearchMap properties={visible} listings={listingRecords} selectedId={selectedId} onSelect={select} mapRef={mapRef} plannedIds={plannedIds} />
    <div className="glass-map-shade" />
    <aside className="glass-property-browser glass-surface" aria-label="Tracked properties">
      <div className="glass-browser-heading"><div><div className="glass-eyebrow">Find your place</div><h1>Properties<span className="glass-count">{state.properties.length}</span></h1></div><button className="glass-circle primary" onClick={() => setEditing({})} aria-label="Add a property"><GlassIcon name="plus" /></button></div>
      <div className="showing-entry"><button className="hs-btn" onClick={() => setShowPlanner(true)}>Plan showing day{showing.stops.length ? ` · ${showing.stops.length} homes` : ""}</button></div>
      <div className="glass-search"><GlassIcon name="search" size={19}/><input type="search" placeholder="Search tracked properties" aria-label="Search tracked properties" value={filters.query} onChange={(event) => updateFilter("query", event.target.value)} /><button className="glass-filter-button" aria-label="Property filters" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><GlassIcon name="filters" size={18}/></button></div>
      <div className="glass-status-filters" role="group" aria-label="Property status">{[["all", "All"], ["watching", "Watching"], ["tours", "Tours"], ["offers", "Offers"]].map(([id, label]) => <button key={id} aria-pressed={filters.status === id} onClick={() => updateFilter("status", id)}>{label}</button>)}</div>
      {showFilters && <div className="glass-filter-panel"><div className="glass-edit-grid"><label><span className="hs-field-lab">Min price</span><input className="hs-in" type="number" min="0" aria-label="Minimum price" placeholder="Any" value={filters.minPrice} onChange={(event) => updateFilter("minPrice", event.target.value)}/></label><label><span className="hs-field-lab">Max price</span><input className="hs-in" type="number" min="0" aria-label="Maximum price" placeholder="Any" value={filters.maxPrice} onChange={(event) => updateFilter("maxPrice", event.target.value)}/></label><label><span className="hs-field-lab">Bedrooms</span><select className="hs-sel" aria-label="Minimum bedrooms" value={filters.beds} onChange={(event) => updateFilter("beds", event.target.value)}>{[["", "Any"], ["2", "2+"], ["3", "3+"], ["4", "4+"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label><span className="hs-field-lab">Sort</span><select className="hs-sel" aria-label="Sort properties" value={filters.sort} onChange={(event) => updateFilter("sort", event.target.value)}><option value="recent">Recently added</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="address">Address</option></select></label></div><button className="glass-text-button" onClick={() => setFilters(initialFilters)}>Reset filters</button></div>}
      {listingErr && <p className="hs-flag" role="status" style={{ padding: "0 18px" }}>Captured listing details are temporarily unavailable.</p>}
      <div className="glass-results-label"><span>{visible.length} {visible.length === 1 ? "property" : "properties"}</span><span>{located} on map</span></div>
      <div className="glass-property-results">
        {visible.map((property) => {
          const record = listingRecords.find((item) => item.listing_id === property.listingId);
          const cover = record && normalizedMedia(record.fields || {}).find((item) => item.kind === "photo");
          return <button className="glass-result" aria-pressed={selectedId === property.id} onClick={() => select(property.id)} key={property.id}>
            <span className="glass-result-photo">{cover ? <img src={cover.archived_url || cover.url} alt="" loading="lazy"/> : <GlassIcon name="overview" size={31}/>}</span>
            <span className="glass-result-copy"><strong>{currency(property.price)}</strong><span className="glass-result-address">{property.address}</span><small>{property.city || "Location not recorded"}</small><span className="glass-result-facts">{[property.beds && `${property.beds} bd`, property.baths && `${property.baths} ba`, property.sqft && `${Number(property.sqft).toLocaleString()} sq ft`].filter(Boolean).join(" · ") || "Add property details"}</span><span className="glass-mini-status">{monitorData?.events?.some(e => e.property_id === property.id && !e.read_at) ? "New listing update · " : ""}{plannedIds.includes(property.id) ? `Showing stop ${plannedIds.indexOf(property.id) + 1} · ` : ""}{property.status}</span></span>
          </button>;
        })}
        {visible.length === 0 && <div className="glass-search-empty"><span className="glass-empty-symbol"><GlassIcon name="properties" size={34}/></span><h2>{state.properties.length ? "No matching properties" : "A new place to call home."}</h2><p>{state.properties.length ? "Try another address or adjust your filters." : "Your next chapter starts here. Capture a listing or add a home to begin your shortlist."}</p><button className="hs-btn" onClick={() => state.properties.length ? setFilters(initialFilters) : setEditing({})}>{state.properties.length ? "Clear filters" : "Add your first property"}</button>{!state.properties.length && <button className="glass-text-button" onClick={() => setShowHelp(true)}>How to capture a listing <GlassIcon name="arrow" size={15}/></button>}</div>}
      </div>
      <div className="glass-browser-footer"><GlassIcon name="heart" size={15}/><span>Your shortlist. Your pace.</span></div>
    </aside>
    <div className="glass-map-title glass-surface"><GlassIcon name="pin" size={18}/><div><strong>North Texas</strong><span>Your home search</span></div></div>
    <div className="glass-map-controls glass-surface" role="group" aria-label="Map controls"><button onClick={fit} aria-label="Show all tracked properties" title="Show all tracked properties"><GlassIcon name="fit"/></button><span/><button onClick={() => mapRef.current?.zoomIn()} aria-label="Zoom in"><GlassIcon name="plus"/></button><button onClick={() => mapRef.current?.zoomOut()} aria-label="Zoom out"><GlassIcon name="minus"/></button></div>
    <button className="glass-mobile-list glass-surface" onClick={() => setShowList(!showList)} aria-expanded={showList}><GlassIcon name={showList ? "properties" : "sidebar"} size={17}/>{showList ? "Explore map" : `Show properties (${visible.length})`}</button>
    {!selected && <div className="glass-map-hint glass-surface"><span className="glass-pulse-dot"/><span>{state.properties.length ? "Select a home to explore the details" : "Room for your next chapter"}</span></div>}
    {selected && <aside className={`glass-detail-sheet glass-surface${detailExpanded ? " is-expanded" : ""}`} aria-label={`${selected.address} property details`}>
      <button className="glass-sheet-grabber" aria-label={detailExpanded ? "Show more map" : "Expand property details"} aria-expanded={detailExpanded}
        onPointerDown={(event) => { sheetGesture.current = { y: event.clientY, dragged: false }; event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerUp={(event) => { const delta = event.clientY - sheetGesture.current.y; if (Math.abs(delta) > 24) { sheetGesture.current.dragged = true; setDetailExpanded(delta < 0); } }}
        onClick={() => { if (sheetGesture.current.dragged) { sheetGesture.current.dragged = false; return; } setDetailExpanded(!detailExpanded); }}><span/></button>
      <div className="glass-detail-hero">{photos.find((item) => item.kind === "photo") ? <button className="glass-detail-image" aria-label="Open property photos" onClick={() => setPhotoIndex(photos.findIndex((item) => item.kind === "photo"))}><img src={photos.find((item) => item.kind === "photo").archived_url || photos.find((item) => item.kind === "photo").url} alt={selected.address}/></button> : <div className="glass-detail-placeholder"><GlassIcon name="overview" size={62}/></div>}<button className="glass-circle glass-detail-close" aria-label="Close property details" onClick={() => setSelectedId(null)}><GlassIcon name="close"/></button><span className="glass-hero-status">{selected.status}</span></div>
      <div className="glass-detail-scroll"><div className="glass-detail-title"><div className="glass-eyebrow">{currency(selected.price)}</div><h2>{selected.address}</h2><p>{selected.city}</p></div>
      {selected.priceObservation && <p className={selected.priceObservation.conflict ? "hs-flag" : "hs-note"} style={{padding:"0 22px"}}>{selected.priceObservation.conflict ? "Sources report different prices at the same observation time. Showing your saved price until confirmed." : <>Last reported asking price · {selected.priceObservation.source} · <time dateTime={selected.priceObservation.observed_at}>{new Date(selected.priceObservation.observed_at).toLocaleString()}</time></>}</p>}
      <div className="glass-detail-actions"><a href={appleMapsUrl(selected, listing, true)} target="_blank" rel="noreferrer" className="hs-btn"><GlassIcon name="arrow" size={18}/>Directions</a><button className="hs-btn ghost" onClick={() => setEditing(selected)}>Edit details</button></div>
      <button className="glass-text-button" onClick={() => setShowPlanner(true)}>Choose homes for a showing day →</button>
      {(monitorData?.subscriptions || []).filter(item => item.property_id === selected.id && ["pending","contingent","sold","off_market","withdrawn","expired"].includes(item.status)).map(item => <p className="hs-flag" key={item.source} style={{padding:"0 22px"}}>Source reports {item.status.replaceAll("_"," ")} · reconfirm showing availability. Your appointment is unchanged.</p>)}
      <div className="glass-detail-stats">{[[selected.beds || "—", "beds"], [selected.baths || "—", "baths"], [selected.sqft ? Number(selected.sqft).toLocaleString() : "—", "sq ft"]].map(([value, label]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
      <div className="glass-detail-meta">{selected.yearBuilt && <span>Built {selected.yearBuilt}</span>}{selected.lotAcres && <span>{selected.lotAcres} acre lot</span>}{selected.hoaMonthly !== null && selected.hoaMonthly !== undefined && String(selected.hoaMonthly).trim() !== "" && <span>{Number(selected.hoaMonthly).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })} HOA / mo</span>}</div>
      <div className="glass-detail-tabs" role="group" aria-label="Property detail sections">{[["overview", "Overview"], ["gallery", "Photos"], ["facts", "Facts"], ["history", "History"], ["source", "Source"]].map(([id, label]) => <button key={id} aria-pressed={detailTab === id} onClick={() => setDetailTab(id)}>{label}</button>)}</div>
      {listing ? renderDossier(listing, detailTab, setPhotoIndex, selected.price) : <div className="glass-detail-note"><GlassIcon name="photo" size={24}/><h3>Make the picture complete.</h3><p>Capture this home’s live Zillow or Redfin listing to add photos, a map location, and source evidence.</p></div>}
      {detailTab === "overview" && <><div className="glass-detail-note"><h3>Your notes</h3><p>{selected.notes || "What feels right? What needs a closer look? Add your observations in Edit details."}</p></div>{flagsFor(selected).length > 0 && <div className="glass-detail-note"><h3>Before you go further</h3>{flagsFor(selected).map((flag, index) => <p className="hs-flag" key={index}>{flag}</p>)}</div>}</>}
      <div className="glass-detail-links">{selected.sourceUrl && <a href={selected.sourceUrl} target="_blank" rel="noreferrer"><GlassIcon name="external" size={16}/>Open original listing</a>}<a href={appleMapsUrl(selected, listing)} target="_blank" rel="noreferrer"><GlassIcon name="properties" size={16}/>Open in Apple Maps</a></div>
      <div className="glass-remove-property">{confirmRemove ? <><p>Remove this home from your tracking list? Its captured evidence will stay archived.</p><button className="hs-btn warn" onClick={remove}>Remove from tracking</button><button className="glass-text-button" onClick={() => setConfirmRemove(false)}>Keep property</button></> : <button className="glass-text-button destructive" onClick={() => setConfirmRemove(true)}>Remove from tracking</button>}</div>
      </div>
    </aside>}
    {showPlanner && <ShowingDay state={state} persist={persist} listingRecords={listingRecords} monitorData={monitorData} onClose={() => setShowPlanner(false)}/>}
    {editing && <PropertyEditor property={editing.id ? editing : null} blankProperty={blankProperty} onSave={saveProperty} onClose={() => setEditing(null)}/>}
    {showHelp && <div className="glass-dialog-backdrop"><article ref={helpRef} className="glass-help glass-surface" role="dialog" aria-modal="true" aria-label="Capture a listing"><button className="glass-circle" aria-label="Close capture help" onClick={() => setShowHelp(false)}><GlassIcon name="close"/></button><span className="glass-empty-symbol"><GlassIcon name="scout" size={35}/></span><h2>Bring a home into focus.</h2><p>Open a home on Zillow or Redfin in Chrome, then choose the Homestead Capture extension. Review the captured details and select Save listing to Homestead.</p><p>Its photos, location, and source details stay together. The home appears here and on your map.</p><button className="hs-btn" onClick={() => setShowHelp(false)}>Got it</button></article></div>}
    {photoIndex !== null && photos.length > 0 && renderLightbox(photos, photoIndex, () => setPhotoIndex(null), setPhotoIndex)}
  </section>;
}
