export const GLASS_CSS = String.raw`
/* Homestead Glass 3 — content beneath a quiet, floating navigation layer. */
html, body, #root { min-height: 100%; margin: 0; }
.hs.hs-app {
  --county-paper:#101d31; --record:rgba(33,49,70,.75); --record-high:rgba(128,163,200,.13);
  --rule:rgba(189,216,247,.16); --record-edge:rgba(190,215,245,.32);
  --ink:#f4f7fc; --reading-ink:#d3ddea; --file-note:#adbed2; --county-teal:#7fcaff;
  --red-clay:#ffa7a2; --ochre:#f6ce84; --glass:rgba(28,45,65,.69); --glass-hover:rgba(153,197,240,.1);
  --glass-selected:rgba(100,183,255,.18); --glass-shadow:0 18px 55px rgba(0,9,24,.27),inset 0 1px 0 rgba(255,255,255,.12);
  --glass-button:#82c9ff; --glass-button-text:#0b2945; --glass-map-tint:rgba(12,32,57,.14);
  background:radial-gradient(ellipse at 65% 5%,rgba(47,98,141,.3),transparent 65%),radial-gradient(ellipse at 5% 90%,rgba(34,95,105,.2),transparent 60%),#101d31;
  color:var(--ink); color-scheme:dark; min-height:100dvh;
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; letter-spacing:-.015em;
}
.hs.hs-app[data-theme="light"] {
  --county-paper:#edf2f8; --record:rgba(255,255,255,.76); --record-high:rgba(38,81,125,.06);
  --rule:rgba(47,74,107,.13); --record-edge:rgba(42,76,115,.3);
  --ink:#162b43; --reading-ink:#304962; --file-note:#586d82; --county-teal:#0067bd;
  --red-clay:#b73535; --ochre:#845900; --glass:rgba(247,251,255,.8); --glass-hover:rgba(65,122,175,.07);
  --glass-selected:rgba(23,115,212,.12); --glass-shadow:0 18px 55px rgba(31,61,94,.14),inset 0 1px 0 rgba(255,255,255,.95);
  --glass-button:#0879db; --glass-button-text:#fff; --glass-map-tint:rgba(237,245,255,.06);
  background:radial-gradient(ellipse at 80% 0%,rgba(164,206,244,.4),transparent 70%),radial-gradient(ellipse at 10% 95%,rgba(167,220,215,.22),transparent 60%),#edf2f8;color-scheme:light;
}
.hs.hs-app *, .hs.hs-app button, .hs.hs-app input, .hs.hs-app select, .hs.hs-app textarea { font-family:inherit!important; }
.hs.hs-app button, .hs.hs-app a { -webkit-tap-highlight-color:transparent; }
.hs.hs-app :focus-visible { outline:3px solid var(--county-teal); outline-offset:3px; }
.hs.hs-app a { color:var(--county-teal); }
.glass-surface, .hs.hs-app .hs-panel, .hs.hs-app .hs-cell, .hs.hs-app .hs-lead {
  background:var(--glass); border:1px solid var(--rule); box-shadow:var(--glass-shadow);
  -webkit-backdrop-filter:blur(30px) saturate(145%);backdrop-filter:blur(30px) saturate(145%);
}
.glass-sidebar { position:fixed;z-index:500;top:18px;bottom:18px;left:18px;width:218px;border-radius:27px;padding:23px 12px 13px;display:flex;flex-direction:column; }
.glass-brand { display:flex;align-items:center;gap:10px;padding:0 10px 23px; }
.glass-brand-symbol { width:39px;height:39px;display:grid;place-items:center;border-radius:13px;color:#e5f5ff;background:linear-gradient(145deg,#547f9f,#175f87 65%,#194d6b);border:1px solid rgba(255,255,255,.3);box-shadow:inset 0 1px 1px rgba(255,255,255,.4),0 5px 12px rgba(0,0,0,.15); }
.glass-brand strong { display:block;font-size:20px;letter-spacing:-.045em;font-weight:650; }
.glass-brand small { display:block;margin-top:3px;font-size:10.5px;color:var(--file-note);letter-spacing:.015em; }
.glass-nav-label { padding:5px 13px 10px;color:var(--file-note);font-size:10px;letter-spacing:.12em;text-transform:uppercase;font-weight:650; }
.glass-nav { display:flex;flex-direction:column;gap:4px; }
.glass-nav .hs-tab { display:flex;align-items:center;gap:12px;border:1px solid transparent;width:100%;padding:12px 13px;min-height:45px;border-radius:13px;font-size:13px;font-weight:550;text-align:left;color:var(--reading-ink);letter-spacing:-.01em; }
.glass-nav .hs-tab svg { color:var(--file-note);flex-shrink:0; }
.glass-nav .hs-tab:hover { background:var(--glass-hover); }
.glass-nav .hs-tab[aria-selected="true"] { background:var(--glass-selected);color:var(--ink);border-color:rgba(125,188,238,.17);box-shadow:inset 0 1px 0 rgba(255,255,255,.08); }
.glass-nav .hs-tab[aria-selected="true"] svg { color:var(--county-teal); }
.glass-nav-count { margin-left:auto;padding:2px 6px;border-radius:7px;color:var(--file-note);font-size:10px;background:var(--record-high); }
.glass-mobile-appearance { display:none; }
.glass-sidebar-footer { margin-top:auto;padding:22px 5px 0; }
.glass-sidebar-place { display:flex;align-items:center;gap:7px;padding:0 6px 14px;font-size:11px;color:var(--file-note); }
.glass-appearance { display:flex;border:1px solid var(--rule);border-radius:13px;background:var(--record-high);padding:3px;gap:2px; }
.glass-appearance button { border:0;background:none;color:var(--file-note);border-radius:10px;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;padding:7px 3px;font-size:9px;cursor:pointer; }
.glass-appearance button[aria-pressed="true"] { background:var(--glass);color:var(--ink);box-shadow:0 2px 6px rgba(0,0,0,.1),inset 0 1px 0 rgba(255,255,255,.16); }
.glass-content { margin-left:254px;padding:35px 40px 80px;max-width:1500px;min-height:100dvh; }
.glass-page-header { display:flex;justify-content:space-between;gap:20px;align-items:center;margin:0 0 30px;padding-bottom:22px;border-bottom:1px solid var(--rule); }
.glass-page-header h1 { margin:0 0 7px;font-size:33px;letter-spacing:-.045em;font-weight:650;line-height:1.1; }
.glass-page-header p { margin:0;color:var(--file-note);font-size:13px; }
.glass-phase-label { border:1px solid var(--rule);border-radius:99px;padding:8px 13px;font-size:11px;white-space:nowrap;display:flex;align-items:center;gap:7px;background:var(--glass); }
.glass-pulse-dot { width:6px;height:6px;display:inline-block;background:var(--county-teal);border-radius:50%;box-shadow:0 0 12px color-mix(in srgb,var(--county-teal) 60%,transparent);flex-shrink:0; }
.hs.hs-app .hs-panel { border-radius:21px;padding:23px;margin-bottom:12px; }
.hs.hs-app .hs-cell { border-radius:18px;padding:19px 21px; }
.hs.hs-app .hs-grid { gap:14px; }
.hs.hs-app .hs-h { font-size:12px;letter-spacing:.01em;text-transform:none;font-weight:650;color:var(--reading-ink);margin:29px 0 13px; }
.hs.hs-app .hs-h::after { opacity:.5; }
.hs.hs-app .hs-num { font-size:32px;letter-spacing:-.045em;font-weight:650; }
.hs.hs-app .hs-num.sm { font-size:23px; }
.hs.hs-app .hs-lab, .hs.hs-app .hs-field-lab { text-transform:none;letter-spacing:.015em;font-size:11px;line-height:1.4; }
.hs.hs-app .hs-note { font-size:13px;line-height:1.65; }
.hs.hs-app .hs-btn { border-radius:12px;padding:10px 16px;min-height:39px;letter-spacing:-.01em;background:var(--glass-button);color:var(--glass-button-text);font-size:12px;font-weight:650;display:inline-flex;align-items:center;justify-content:center;gap:7px;text-decoration:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.15); }
.hs.hs-app .hs-btn.ghost { border:1px solid var(--rule);background:var(--record-high);color:var(--reading-ink);box-shadow:none; }
.hs.hs-app .hs-btn.warn { background:color-mix(in srgb,var(--red-clay) 15%,transparent);color:var(--red-clay);border:1px solid color-mix(in srgb,var(--red-clay) 30%,transparent); }
.hs.hs-app .hs-btn.small { min-height:32px;padding:7px 12px;font-size:11px; }
.hs.hs-app .hs-in, .hs.hs-app .hs-sel { background:var(--record-high);border:1px solid var(--record-edge);border-radius:10px;min-height:39px;padding:9px 11px;font-size:13px; }
.hs.hs-app .hs-sel option { color:var(--ink);background:var(--county-paper); }
.hs.hs-app .hs-field-lab { margin-bottom:6px; }
.hs.hs-app .hs-status, .hs.hs-app .hs-tag, .hs.hs-app .hs-kind, .hs.hs-app .hs-lead-src { border-radius:8px;letter-spacing:.025em;font-size:10px;text-transform:none;padding:4px 8px; }
.hs.hs-app .hs-check { border-radius:5px;width:18px;height:18px; }
.hs.hs-app .hs-check[aria-checked="true"]::after { left:5px;top:2px; }
.hs.hs-app .hs-lead { border-radius:20px;padding:20px; }
.hs.hs-app .hs-phase-name, .hs.hs-app .hs-lead-addr, .hs.hs-app .hs-record-title, .hs.hs-app .hs-property-title, .hs.hs-app .hs-dossier-subhead { letter-spacing:-.025em; }
.hs.hs-app .hs-stage { border-radius:14px;padding:13px 12px; }
.hs.hs-app .hs-stage[aria-current="step"] { background:var(--glass-selected);color:var(--ink);border-color:var(--county-teal); }
.hs.hs-app .hs-stage-n, .hs.hs-app .hs-phase-when { font-size:10px;letter-spacing:.02em; }
.hs.hs-app .hs-stage-t { font-size:13px; }
.hs.hs-app .hs-task { padding:13px 0; }
.hs.hs-app .hs-fence { padding:12px 0 7px; }
.hs.hs-app .hs-fence-rail { height:24px; }
.hs.hs-app .hs-fence-wire { height:9px;top:4px;border-radius:20px;background:var(--record-high); }
.hs.hs-app .hs-fence-wire.w2, .hs.hs-app .hs-posts { display:none; }
.hs.hs-app .hs-fence-wire-fill { height:9px!important;top:4px!important;border-radius:20px;background:linear-gradient(90deg,#61a9fb,#7bd4e9);box-shadow:0 0 17px rgba(93,177,239,.2); }
.hs.hs-app .hs-fence-wire-fill + .hs-fence-wire-fill { display:none; }
.hs.hs-app .hs-fence-labels { margin-top:0;font-size:10px;letter-spacing:.01em; }
.hs.hs-app .hs-empty-t { font-size:25px;letter-spacing:-.035em; }
.hs.hs-app .hs-empty { font-size:13px; }
.hs.hs-app .hs-specs, .hs.hs-app .hs-item { border-color:var(--rule); }
.hs.hs-app .hs-data-table { font-size:12px; }
.hs.hs-app .hs-data-table th { font-size:10px;text-transform:none;letter-spacing:0; }
.hs.hs-app .hs-fact-grid, .hs.hs-app .hs-media-card, .hs.hs-app .hs-floorplan-card, .hs.hs-app .hs-dossier-summary>div { border-radius:13px;overflow:hidden; }
.hs.hs-app .hs-fact-key, .hs.hs-app .hs-dossier-label { font-size:10px;letter-spacing:0;text-transform:none; }
.hs.hs-app .hs-fact-value { font-size:12px; }
.hs.hs-app .hs-dossier-summary { grid-template-columns:repeat(3,minmax(0,1fr)); }
.hs.hs-app .hs-dossier-summary>div { padding:10px;background:var(--record-high); }
.hs.hs-app .hs-dossier-value { font-size:17px; }
.hs.hs-app .hs-dossier-description { font-size:14px;line-height:1.7; }
.hs.hs-app .hs-modal-backdrop { background:rgba(6,17,33,.55);backdrop-filter:blur(12px); }
.hs.hs-app .hs-property-modal { border-radius:25px;background:var(--glass);backdrop-filter:blur(40px); }
.hs.hs-app .hs-modal-head { background:var(--glass);backdrop-filter:blur(30px); }
.hs.hs-app .hs-modal-tab { border-radius:8px 8px 0 0; }
.hs.hs-app .hs-lightbox button { border-radius:15px; }
.hs.hs-app .hs-reader-shell { background:var(--county-paper);color:var(--ink); }
.hs.hs-app .hs-reader-toolbar { background:var(--glass);backdrop-filter:blur(30px); }
.hs.hs-app.hs-reader-shell { background:var(--county-paper);color:var(--ink); }
.hs.hs-app .hs-reader-bar,.hs.hs-app .hs-reader-status { background:var(--glass);backdrop-filter:blur(25px);border-color:var(--rule); }
.glass-reader-appearance { width:156px;flex-shrink:0; }
.glass-content.is-properties { margin:0;padding:0;max-width:none;height:100dvh;overflow:hidden; }
.glass-properties { position:relative;height:100dvh;width:100%;overflow:hidden;background:#29425d; }
.glass-map-canvas { position:absolute;inset:0;z-index:0;background:#2a415b; }
.hs[data-theme="dark"] .glass-map-canvas .leaflet-tile-pane { filter:grayscale(1) invert(1) sepia(1) hue-rotate(165deg) saturate(1.35) brightness(1.25) contrast(.73); }
.hs[data-theme="light"] .glass-map-canvas .leaflet-tile-pane { filter:saturate(.5) brightness(1.03); }
.glass-map-shade { position:absolute;inset:0;z-index:1;pointer-events:none;background:linear-gradient(90deg,rgba(10,30,52,.28),transparent 55%),var(--glass-map-tint); }
.glass-map-canvas .leaflet-control-attribution { background:var(--glass);color:var(--file-note);padding:4px 8px;border-radius:8px 0 0 0;font-size:9px; }
.glass-map-canvas .leaflet-control-attribution a { color:var(--file-note); }
.glass-marker-wrap { background:none;border:0; }
.glass-price-pin { display:inline-flex;align-items:center;justify-content:center;min-width:80px;height:38px;padding:0 14px;background:#0069db;border:2px solid #fff;color:#fff;font-size:13px;font-weight:800;border-radius:22px;box-shadow:0 4px 12px rgba(0,0,0,.65),0 0 0 3px rgba(5,20,40,.35);white-space:nowrap;transition:transform .15s;position:relative; }
.glass-price-pin::after { content:"";position:absolute;bottom:-7px;left:calc(50% - 5px);width:9px;height:9px;transform:rotate(45deg);background:#0069db;border-right:2px solid #fff;border-bottom:2px solid #fff; }
.glass-price-pin.selected { background:#ffe06b;color:#142033;transform:scale(1.17);border-color:#fff;box-shadow:0 5px 18px rgba(0,0,0,.7),0 0 0 5px rgba(255,224,107,.32);z-index:2; }.glass-price-pin.selected::after { background:#ffe06b; }
.glass-marker-wrap:focus-visible .glass-price-pin { outline:4px solid #ffe06b;outline-offset:4px; }

.glass-property-browser { position:absolute;z-index:100;left:252px;top:18px;bottom:18px;width:324px;border-radius:27px;display:flex;flex-direction:column;overflow:hidden; }
.glass-browser-heading { display:flex;justify-content:space-between;align-items:center;padding:24px 21px 18px; }
.glass-eyebrow { font-size:10px;font-weight:600;letter-spacing:.05em;color:var(--county-teal);margin-bottom:6px; }
.glass-browser-heading h1 { margin:0;font-size:28px;letter-spacing:-.045em;font-weight:650;display:flex;gap:10px;align-items:center; }
.glass-count { color:var(--file-note);font-size:13px;letter-spacing:0;padding:4px 8px;background:var(--record-high);border-radius:9px;font-weight:500; }
.glass-circle { display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--rule);border-radius:50%;width:34px;height:34px;flex-shrink:0;background:var(--record-high);color:var(--ink);cursor:pointer; }
.glass-circle.primary { background:var(--glass-selected);color:var(--county-teal); }
.glass-circle:hover { background:var(--glass-hover); }
.glass-search { display:flex;align-items:center;gap:8px;border:1px solid var(--rule);border-radius:13px;background:var(--record-high);padding:0 10px;height:43px;margin:0 17px;color:var(--file-note); }
.glass-search input { border:0;outline:none!important;background:none;box-shadow:none;color:var(--ink);min-width:0;flex:1;font-size:12px; }
.glass-search input::placeholder { color:var(--file-note);opacity:.9; }
.glass-search:focus-within { outline:2px solid var(--county-teal);outline-offset:2px; }
.glass-filter-button { border:0;border-left:1px solid var(--rule);padding:1px 0 1px 8px;background:none;color:var(--county-teal);cursor:pointer; }
.glass-status-filters { display:flex;gap:3px;margin:15px 16px 10px;background:var(--record-high);padding:3px;border-radius:11px; }
.glass-status-filters button { color:var(--file-note);background:none;border:0;border-radius:8px;flex:1;padding:7px 3px;font-size:10px;font-weight:600;cursor:pointer; }
.glass-status-filters button[aria-pressed="true"] { color:var(--ink);background:var(--glass);box-shadow:0 2px 5px rgba(0,0,0,.12),inset 0 1px 0 rgba(255,255,255,.1); }
.glass-filter-panel { padding:8px 18px 12px;border-bottom:1px solid var(--rule); }
.glass-filter-panel .hs-in,.glass-filter-panel .hs-sel { min-height:34px!important;font-size:11px!important;padding:6px 8px!important; }
.glass-edit-grid { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px; }
.glass-results-label { display:flex;justify-content:space-between;color:var(--file-note);font-size:10px;padding:8px 22px 12px;border-bottom:1px solid var(--rule); }
.glass-property-results { flex:1;overflow-y:auto;overscroll-behavior:contain;min-height:0;scrollbar-width:thin; }
.glass-result { display:flex;gap:13px;align-items:center;text-align:left;border:0;border-bottom:1px solid var(--rule);background:none;width:100%;padding:17px;color:var(--ink);cursor:pointer; }
.glass-result:hover { background:var(--glass-hover); }
.glass-result[aria-pressed="true"] { background:var(--glass-selected);box-shadow:inset 3px 0 0 var(--county-teal); }
.glass-result-photo { width:78px;height:85px;border-radius:15px;background:linear-gradient(150deg,rgba(84,151,202,.22),rgba(71,132,137,.17));display:grid;place-items:center;flex-shrink:0;color:var(--county-teal);overflow:hidden; }
.glass-result-photo img { width:100%;height:100%;object-fit:cover; }
.glass-result-copy { display:flex;flex-direction:column;min-width:0;gap:4px; }
.glass-result-copy strong { font-size:17px;font-weight:650;letter-spacing:-.035em; }
.glass-result-address { font-size:12px;font-weight:550;line-height:1.4; }
.glass-result-copy small { color:var(--file-note);font-size:10px;line-height:1.4; }
.glass-result-facts { font-size:10px;color:var(--file-note); }
.glass-mini-status { font-size:9px;color:var(--county-teal);text-transform:capitalize; }
.glass-search-empty { padding:44px 25px 30px;text-align:center; }
.glass-empty-symbol { width:68px;height:68px;border-radius:21px;display:grid;place-items:center;margin:0 auto 21px;background:linear-gradient(150deg,rgba(114,193,241,.2),rgba(84,162,170,.1));border:1px solid var(--rule);color:var(--county-teal);box-shadow:inset 0 1px 0 rgba(255,255,255,.12); }
.glass-search-empty h2 { font-size:23px;letter-spacing:-.045em;line-height:1.15;font-weight:600;margin:0 0 13px; }
.glass-search-empty p { font-size:12px;line-height:1.7;color:var(--file-note);margin:0 0 23px; }
.glass-search-empty .hs-btn { width:100%;font-size:11px; }
.glass-text-button { display:inline-flex;gap:6px;align-items:center;justify-content:center;background:none;border:0;color:var(--county-teal);font-size:11px;padding:12px 0;cursor:pointer; }
.glass-browser-footer { display:flex;align-items:center;justify-content:center;gap:7px;padding:17px;border-top:1px solid var(--rule);color:var(--file-note);font-size:10px; }
.glass-map-title { position:absolute;top:20px;right:20px;z-index:60;border-radius:19px;display:flex;align-items:center;gap:11px;padding:12px 18px;min-width:166px; }
.glass-map-title svg { color:var(--county-teal); }
.glass-map-title strong { display:block;font-size:12px;font-weight:600; }
.glass-map-title span { display:block;font-size:10px;color:var(--file-note);margin-top:4px; }
.glass-map-controls { position:absolute;right:20px;top:108px;z-index:60;border-radius:19px;padding:5px;display:flex;flex-direction:column; }
.glass-map-controls button { width:39px;height:41px;background:none;border:0;color:var(--ink);display:grid;place-items:center;border-radius:13px;cursor:pointer; }
.glass-map-controls button:hover { background:var(--glass-hover); }
.glass-map-controls>span { height:1px;background:var(--rule);margin:3px 5px; }
.glass-map-hint { position:absolute;bottom:28px;left:calc(50% + 190px);transform:translateX(-50%);border-radius:99px;z-index:50;padding:12px 19px;display:flex;align-items:center;gap:9px;white-space:nowrap;color:var(--reading-ink);font-size:11px; }
.glass-mobile-list { display:none; }
.glass-detail-sheet { position:absolute;z-index:120;right:18px;top:18px;bottom:18px;width:376px;border-radius:27px;overflow:hidden;display:flex;flex-direction:column; }
.glass-sheet-grabber { display:none; }
.glass-detail-hero { height:180px;flex-shrink:0;position:relative;background:var(--record-high); }
.glass-detail-image { display:block;padding:0;border:0;width:100%;height:100%;background:none;cursor:zoom-in; }
.glass-detail-image>img { height:100%;width:100%;object-fit:cover;cursor:zoom-in; }
.glass-detail-placeholder { height:100%;display:grid;place-items:center;color:var(--county-teal);background:linear-gradient(140deg,rgba(112,167,209,.18),rgba(20,92,124,.3)); }
.glass-detail-close { position:absolute;right:13px;top:13px;background:var(--glass);backdrop-filter:blur(10px); }
.glass-hero-status { position:absolute;bottom:14px;left:18px;border-radius:99px;padding:6px 10px;background:var(--glass);backdrop-filter:blur(12px);font-size:10px;text-transform:capitalize;color:var(--ink);border:1px solid var(--rule); }
.glass-detail-scroll { overflow:auto;overflow-x:hidden;overscroll-behavior:contain;padding:22px;scrollbar-width:thin; }
.glass-detail-title h2 { margin:0;font-size:27px;line-height:1.13;letter-spacing:-.045em;font-weight:650; }
.glass-detail-title p { color:var(--file-note);font-size:12px;margin:8px 0 18px; }
.glass-detail-title .glass-eyebrow { font-size:16px;letter-spacing:-.015em;margin-bottom:9px; }
.glass-detail-actions { display:flex;gap:9px; }
.glass-detail-actions .hs-btn { flex:1;font-size:11px;padding:9px; }
.glass-detail-stats { display:flex;border-top:1px solid var(--rule);border-bottom:1px solid var(--rule);padding:18px 0;margin-top:21px; }
.glass-detail-stats>div { flex:1;text-align:center;border-right:1px solid var(--rule); }
.glass-detail-stats>div:last-child { border:0; }
.glass-detail-stats strong { display:block;font-size:21px;font-weight:550;letter-spacing:-.035em; }
.glass-detail-stats span { font-size:10px;color:var(--file-note);display:block;margin-top:4px; }
.glass-detail-sheet .hs-dossier-summary { display:none; }
.glass-detail-meta { display:flex;gap:8px;flex-wrap:wrap;padding-top:16px;font-size:10px;color:var(--file-note); }
.glass-detail-meta span { border:1px solid var(--rule);border-radius:8px;padding:6px 8px;background:var(--record-high); }
.glass-detail-tabs { display:flex;gap:2px;padding:13px 0;border-bottom:1px solid var(--rule);overflow:auto; }
.glass-detail-tabs button { border:0;background:none;border-radius:8px;padding:7px 9px;color:var(--file-note);font-size:10px;cursor:pointer;white-space:nowrap; }
.glass-detail-tabs button[aria-pressed="true"] { color:var(--ink);background:var(--glass-selected); }
.glass-detail-note { padding:17px 0;border-bottom:1px solid var(--rule); }
.glass-detail-note h3 { font-size:14px;font-weight:600;margin:6px 0 9px; }
.glass-detail-note p { font-size:12px;line-height:1.65;color:var(--file-note); }
.glass-detail-links { display:flex;flex-direction:column;gap:13px;padding:20px 0; }
.glass-detail-links a { display:flex;align-items:center;gap:8px;font-size:12px;text-decoration:none; }
.glass-remove-property { border-top:1px solid var(--rule);padding-top:8px; }
.glass-remove-property p { font-size:12px;line-height:1.5;color:var(--file-note); }
.glass-remove-property .hs-btn { margin-right:10px; }
.destructive { color:var(--red-clay); }
.has-selection .glass-map-controls { right:412px; }
.has-selection .glass-map-title { right:412px; }
.glass-dialog-backdrop { position:fixed;inset:0;background:rgba(7,20,35,.45);backdrop-filter:blur(9px);z-index:1100;display:grid;place-items:center;padding:22px; }
.glass-editor { width:min(640px,94vw);border-radius:27px;padding:25px;max-height:90dvh;overflow:auto; }
.glass-sheet-header { display:flex;justify-content:space-between;gap:20px;align-items:center;margin-bottom:13px; }
.glass-sheet-header h2 { margin:0;font-size:25px;letter-spacing:-.04em; }
.glass-editor>.glass-edit-grid { margin:22px 0; }
.glass-editor-footer { display:flex;gap:10px;justify-content:flex-end;margin-top:20px; }
.glass-help { position:relative;width:min(430px,93vw);padding:35px;border-radius:28px;text-align:center; }
.glass-help>.glass-circle { position:absolute;right:14px;top:14px; }
.glass-help h2 { font-size:27px;letter-spacing:-.045em; }
.glass-help p { color:var(--file-note);font-size:13px;line-height:1.75; }
.glass-help .hs-btn { margin-top:10px; }
.is-properties>.hs-panel,.is-properties>.glass-pending-capture { position:fixed;z-index:1000;top:20px;left:260px;right:25px;max-height:calc(100dvh - 40px);overflow:auto; }
.glass-save-warning { position:fixed!important;z-index:1400!important;bottom:20px!important;top:auto!important;left:260px!important;right:25px!important;padding:16px!important; }
@media(min-width:1700px) { .glass-property-browser { width:360px; }.glass-detail-sheet { width:420px; }.has-selection .glass-map-controls,.has-selection .glass-map-title { right:457px; } }
@media(max-width:1150px) and (min-width:761px) { .glass-sidebar { width:190px; }.glass-brand strong { font-size:17px; }.glass-property-browser { left:224px;width:290px; }.glass-content { margin-left:210px;padding:30px; }.glass-detail-sheet { width:330px; }.has-selection .glass-map-controls,.has-selection .glass-map-title { right:366px; }.has-selection .glass-map-title { display:none; }.has-selection .glass-property-browser { display:none; }.glass-map-hint { left:70%;font-size:10px; } }
@media(max-width:760px) {
  .glass-sidebar { top:auto;bottom:12px;left:12px;right:12px;width:auto;height:70px;border-radius:24px;padding:7px 5px;z-index:600; }
  .glass-brand,.glass-nav-label,.glass-sidebar-place,.glass-nav-count { display:none; }
  .glass-nav { flex-direction:row;gap:0;justify-content:space-around;width:100%;height:100%; }
  .glass-nav .hs-tab { flex-direction:column;justify-content:center;gap:5px;padding:5px 1px;min-height:0;min-width:0;flex:1;border-radius:17px;font-size:8px; }
  .glass-nav .hs-tab svg { width:19px;height:19px; }
  .glass-sidebar-footer { display:none; }
  .glass-mobile-appearance { display:block;position:fixed;top:13px;right:14px;width:144px;z-index:700; }
  .glass-circle { width:44px;height:44px; }
  .glass-appearance { background:var(--glass);backdrop-filter:blur(30px);box-shadow:var(--glass-shadow);border-radius:14px; }
  .glass-appearance button { padding:7px 2px;font-size:8px;gap:4px;min-height:44px; }
  .glass-appearance button svg { width:15px;height:15px; }
  .glass-content { margin:0;padding:28px 17px 110px;max-width:100%; }
  .glass-page-header { min-height:50px;padding:0 135px 18px 0;margin-bottom:21px; }
  .glass-page-header h1 { font-size:28px; }.glass-page-header p { font-size:11px;line-height:1.5; }.glass-phase-label { display:none; }
  .hs.hs-app .hs-panel { padding:18px;border-radius:19px; }.hs.hs-app .hs-num { font-size:27px; }.hs.hs-app .hs-grid { gap:10px; }
  .hs.hs-app .hs-g4 { grid-template-columns:repeat(2,minmax(0,1fr)); }.hs.hs-app .hs-g2 { grid-template-columns:1fr; }
  .glass-property-browser { left:12px;right:12px;top:auto;bottom:96px;width:auto;height:47dvh;max-height:510px;border-radius:25px; }
  .glass-browser-heading { padding:17px 19px 12px; }.glass-browser-heading h1 { font-size:24px; }.glass-browser-heading .glass-eyebrow { display:none; }
  .glass-search { height:39px; }.glass-status-filters { margin:10px 16px 5px; }.glass-results-label { padding:7px 20px 9px; }
  .glass-search-empty { padding:23px; }.glass-search-empty .glass-empty-symbol { display:none; }.glass-search-empty h2 { font-size:22px; }.glass-search-empty p { margin-bottom:16px; }
  .glass-browser-footer { display:none; }.glass-mobile-list { display:flex;position:absolute;left:15px;top:18px;z-index:100;padding:11px 14px;border-radius:99px;gap:7px;align-items:center;border:1px solid var(--rule);color:var(--ink);font-size:11px;cursor:pointer; }
  .glass-map-title { display:none; }.glass-map-controls { top:88px;right:14px; }.glass-map-controls button { width:35px;height:36px; }
  .glass-map-hint { display:none; }.glass-properties .leaflet-control-attribution { bottom:83px; }
  .glass-properties.list-collapsed .glass-property-browser { display:none; }
  .glass-detail-sheet { left:12px;right:12px;top:auto;bottom:96px;width:auto;max-height:75dvh;height:46dvh;border-radius:25px;transition:height .25s ease; }
  .glass-detail-sheet.is-expanded { height:75dvh; }
  .glass-sheet-grabber { display:grid;place-items:center;position:absolute;z-index:3;top:4px;left:50%;transform:translateX(-50%);width:60px;height:28px;border:0;background:none;cursor:ns-resize;touch-action:none; }.glass-sheet-grabber span { width:32px;height:4px;border-radius:8px;background:rgba(255,255,255,.8);box-shadow:0 1px 3px rgba(0,0,0,.4); }
  .glass-detail-hero { height:155px; }.glass-detail-scroll { padding:20px; }.glass-detail-title h2 { font-size:25px; }
  .has-selection .glass-property-browser { display:none; }.has-selection .glass-map-controls { right:14px; }.has-selection .glass-mobile-list { display:none; }
  .glass-reader-appearance { width:132px; }.glass-reader-appearance .glass-appearance button span { display:none; }.hs.hs-app .hs-reader-bar { gap:9px;padding:12px; }.hs.hs-app .hs-reader-title { font-size:14px; }
  .glass-editor { padding:22px; }.glass-editor>.glass-edit-grid { gap:12px; }.glass-help { padding:30px; }
  .is-properties>.glass-pending-capture { left:12px;right:12px;top:74px;max-height:calc(100dvh - 170px); }
  .glass-save-warning { left:12px!important;right:12px!important;bottom:95px!important; }
  .glass-detail-sheet .hs-fact-grid { grid-template-columns:1fr; }.glass-detail-sheet .hs-media-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
}
@media(prefers-reduced-motion:reduce) { .hs.hs-app *, .hs.hs-app *::before,.hs.hs-app *::after { scroll-behavior:auto!important;transition:none!important;animation:none!important; } }
@media(prefers-reduced-transparency:reduce) { .hs.hs-app { --glass:var(--county-paper); }.glass-surface,.hs.hs-app .hs-panel,.hs.hs-app .hs-cell,.hs.hs-app .hs-lead { backdrop-filter:none;-webkit-backdrop-filter:none; } }
@supports not (backdrop-filter:blur(1px)) { .hs.hs-app { --glass:var(--county-paper); } }

.showing-entry { padding:0 18px 12px; }.showing-entry .hs-btn { width:100%;justify-content:center; }
.showing-backdrop { z-index:1000; }.showing-planner { width:min(1060px,100%);height:min(90dvh,1000px);display:flex;flex-direction:column;border-radius:28px;overflow:hidden; }
.showing-header { display:flex;align-items:flex-start;justify-content:space-between;padding:25px 30px 16px;gap:15px; }.showing-header h2 { font-size:30px;margin:5px 0;letter-spacing:-1px; }.showing-header p { margin:0;color:var(--dust);font-size:13px; }
.showing-scroll { padding:5px 30px 25px;overflow:auto;min-height:0; }.showing-date-grid { display:grid;grid-template-columns:1fr 1.5fr;gap:16px; }.showing-shortcuts { display:flex;gap:10px;margin:12px 0 22px; }.showing-shortcuts button { flex-direction:column;align-items:flex-start;gap:3px; }.showing-shortcuts small { font-size:10px;font-weight:400; }
.showing-columns { display:grid;grid-template-columns:minmax(200px,.8fr) minmax(0,1.5fr);gap:24px;margin-bottom:22px; }.showing-planner h3 { font-size:17px;margin:8px 0; }.showing-home-choices { display:grid;gap:8px; }.showing-home-choice { display:flex;align-items:center;gap:12px;padding:13px;background:var(--record);border:1px solid var(--rule);border-radius:14px;cursor:pointer; }.showing-home-choice input { width:20px;height:20px;accent-color:var(--county-teal);flex-shrink:0; }.showing-home-choice strong,.showing-stop strong { display:block;font-size:13px;overflow-wrap:anywhere; }.showing-home-choice small,.showing-stop-heading small { display:block;color:var(--dust);font-size:11px;margin-top:4px; }
.showing-stops { padding:0;margin:0;list-style:none;display:grid;gap:12px; }.showing-stop { padding:15px;background:var(--record);border:1px solid var(--rule);border-radius:17px; }.showing-stop-heading { display:flex;align-items:center;gap:9px;margin-bottom:12px; }.showing-stop-heading>div:nth-child(2) { flex:1;min-width:0; }.showing-number { display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--county-teal);color:var(--county-paper);font-weight:700;flex-shrink:0; }.showing-order-buttons { display:flex;gap:3px; }.showing-order-buttons button { min-width:30px;min-height:36px;border:1px solid var(--rule);background:var(--record-high);color:var(--ink);border-radius:8px;cursor:pointer; }.showing-order-buttons button:disabled { opacity:.3;cursor:default; }
.showing-stop-fields { display:grid;grid-template-columns:1.5fr 1fr;gap:10px;margin-bottom:12px; }.showing-stop-fields .hs-field-lab { font-size:9px; }.showing-links { display:flex;gap:14px;flex-wrap:wrap;margin:12px 0 4px; }.showing-links a { color:var(--county-teal);font-size:11px; }.showing-notice { background:var(--record-high);border:1px solid var(--rule);border-radius:12px;padding:12px;font-size:12px;line-height:1.6;margin:10px 0; }.showing-empty { padding:25px;border:1px dashed var(--rule);border-radius:16px;color:var(--dust);font-size:13px; }.showing-handoff { border-top:1px solid var(--rule);padding-top:15px;margin-top:20px; }.showing-actions { display:flex;gap:8px;flex-wrap:wrap;margin:12px 0; }.showing-request { min-height:300px;white-space:pre-wrap;line-height:1.6!important; }.showing-footer { display:flex;gap:15px;justify-content:space-between;align-items:center;border-top:1px solid var(--rule);padding:16px 30px; }.showing-footer>span { flex:1;font-size:12px;color:var(--dust); }.showing-print { display:none; }
@media(max-width:760px) { .showing-backdrop { padding:8px; }.showing-planner { height:calc(100dvh - 16px);max-height:none;border-radius:23px; }.showing-header { padding:20px 18px 12px; }.showing-header h2 { font-size:26px; }.showing-scroll { padding:4px 18px 20px; }.showing-columns,.showing-date-grid { grid-template-columns:1fr;gap:14px; }.showing-home-choices { max-height:210px;overflow:auto; }.showing-footer { padding:13px 18px;flex-wrap:wrap; }.showing-footer .hs-btn { width:100%;justify-content:center; }.showing-order-buttons button { min-width:36px;min-height:40px; }.showing-stop-fields { grid-template-columns:1fr; }.showing-shortcuts { gap:8px; }.showing-shortcuts .hs-btn { padding:10px;font-size:11px; }.glass-property-browser { height:52dvh; } }
@media print { @page { margin:18mm; } body { background:white!important; } body>*:not(.showing-print) { display:none!important; } .showing-print { display:block!important;color:#111!important;font:11pt/1.5 -apple-system,BlinkMacSystemFont,Arial,sans-serif; }.showing-print h1 { font-size:20pt;margin-bottom:20px; }.showing-print pre { font:inherit;white-space:pre-wrap;overflow-wrap:anywhere; } }
`;
