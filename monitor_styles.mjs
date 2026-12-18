export const NOTIFICATION_CSS = String.raw`
.hs-monitor-trigger { display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:10px 14px;min-height:44px;border-radius:14px;border:1px solid var(--rule);background:var(--glass);color:var(--ink);box-shadow:var(--glass-shadow);font:inherit;font-size:12px;font-weight:600;cursor:pointer;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px); }
.hs-monitor-count { display:inline-flex;align-items:center;justify-content:center;min-width:22px;min-height:22px;padding:1px 5px;box-sizing:border-box;border-radius:99px;background:var(--county-teal);color:var(--county-paper);font-size:11px; }
.hs-monitor-alert { color:var(--ochre);font-weight:800; }
.hs-monitor-dialog { margin:auto;width:min(640px,calc(100vw - 36px));max-width:calc(100vw - 36px);max-height:calc(100dvh - 36px);padding:0;overflow:hidden;border:1px solid var(--record-edge);border-radius:26px;background:var(--county-paper);color:var(--ink);box-shadow:0 28px 100px rgba(0,0,0,.35);box-sizing:border-box; }
.hs-monitor-dialog[open] { display:flex;flex-direction:column; }
.hs-monitor-dialog::backdrop { background:rgba(4,16,30,.55);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px); }
.hs-monitor-head { display:flex;justify-content:space-between;gap:16px;padding:23px 24px 17px;align-items:flex-start;flex:none;background:var(--glass);border-bottom:1px solid var(--rule); }
.hs-monitor-head h2 { font-size:25px;line-height:1.2;letter-spacing:-.035em;margin:0 0 7px; }
.hs-monitor-head p { font-size:13px;line-height:1.5;margin:0;color:var(--file-note); }
.hs-monitor-dialog button { cursor:pointer;border:1px solid var(--rule);border-radius:10px;background:var(--record-high);color:var(--ink);font:inherit;font-size:12px;min-height:40px;padding:9px 12px; }
.hs-monitor-dialog button:hover { background:var(--glass-hover); }
.hs-monitor-dialog button:disabled { cursor:default;opacity:.55; }
.hs-monitor-dialog .hs-monitor-icon { display:grid;place-items:center;min-width:44px;min-height:44px;padding:10px;flex-shrink:0; }
.hs-monitor-toolbar { display:flex;flex-wrap:wrap;gap:9px;padding:14px 24px 0;flex:none; }
.hs-monitor-live { min-height:22px;padding:7px 24px;font-size:12px;line-height:1.5;color:var(--file-note);flex:none; }
.hs-monitor-scroll { min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 24px 24px; }
.hs-monitor-dialog h3 { font-size:15px;letter-spacing:-.015em;margin:24px 0 12px; }
.hs-monitor-delivery,.hs-monitor-warning,.hs-monitor-empty { padding:14px 16px;border:1px solid var(--rule);border-radius:15px;background:var(--record-high);font-size:13px;line-height:1.55; }
.hs-monitor-delivery p,.hs-monitor-empty p,.hs-monitor-warning p { margin:5px 0 0;color:var(--reading-ink); }
.hs-monitor-delivery.needs-attention { border-color:color-mix(in srgb,var(--ochre) 45%,transparent); }
.hs-monitor-warning { margin:0 24px 14px;border-color:var(--red-clay);flex:none; }
.hs-monitor-warning p { margin:0 0 10px; }
.hs-monitor-events { list-style:none;padding:0;margin:0; }
.hs-monitor-events li { border-top:1px solid var(--rule);padding:17px 0; }
.hs-monitor-event-title { display:flex;justify-content:space-between;gap:10px;align-items:center;font-size:14px; }
.hs-monitor-unread { font-size:10px;font-weight:650;color:var(--county-teal);background:var(--glass-selected);border-radius:99px;padding:4px 7px;flex-shrink:0; }
.hs-monitor-dialog .hs-monitor-property { display:block;text-align:left;padding:5px 0;min-height:40px;background:none;border:0;color:var(--county-teal);font-size:13px;text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere; }
.hs-monitor-address { margin:9px 0;font-size:13px;overflow-wrap:anywhere; }
.hs-monitor-change { font-size:14px;line-height:1.5;margin:4px 0 7px;overflow-wrap:anywhere; }
.hs-monitor-meta { font-size:11px;line-height:1.65;color:var(--file-note);font-weight:400;margin:5px 0; }
.hs-monitor-dialog .hs-monitor-read { margin-top:6px;min-height:36px;font-size:11px; }
.hs-monitor-coverage ul { list-style:none;margin:0;padding:0; }
.hs-monitor-coverage li { display:flex;flex-direction:column;gap:4px;padding:13px 0;border-top:1px solid var(--rule);font-size:12px;line-height:1.5;overflow-wrap:anywhere; }
.hs-monitor-coverage li>span { color:var(--file-note); }
.hs-monitor-coverage li p { margin:2px 0;color:var(--reading-ink); }
.hs-monitor-footnote { font-size:11px;line-height:1.65;color:var(--file-note);border-top:1px solid var(--rule);padding-top:14px;margin:14px 0 0; }
.hs-monitor-sr { position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0; }
.hs-monitor-dialog :focus-visible,.hs-monitor-trigger:focus-visible { outline:3px solid var(--county-teal);outline-offset:3px; }
@media(max-width:600px) { .hs-monitor-dialog { width:calc(100vw - 16px);max-width:calc(100vw - 16px);max-height:calc(100dvh - 16px);border-radius:22px; }.hs-monitor-head { padding:19px 18px 15px; }.hs-monitor-toolbar { padding:12px 18px 0; }.hs-monitor-live { padding:7px 18px; }.hs-monitor-scroll { padding:0 18px 20px; }.hs-monitor-warning { margin:0 18px 12px; }.hs-monitor-head h2 { font-size:23px; }.hs-monitor-toolbar button { flex:1; }.hs-monitor-event-title { align-items:flex-start; } }
@media(prefers-reduced-transparency:reduce) { .hs-monitor-trigger,.hs-monitor-head { background:var(--county-paper);backdrop-filter:none;-webkit-backdrop-filter:none; }.hs-monitor-dialog::backdrop { backdrop-filter:none;-webkit-backdrop-filter:none; } }
@media(prefers-reduced-motion:reduce) { .hs-monitor-dialog,.hs-monitor-dialog * { animation:none!important;transition:none!important;scroll-behavior:auto!important; } }

.hs-monitor-shell { position:fixed;right:100px;top:100px;z-index:500; }.hs-monitor-shell .hs-monitor-trigger { background:var(--record); }
@media(max-width:760px) { .hs-monitor-shell { top:70px;left:14px;right:auto; }.hs-monitor-trigger { padding:8px 12px;font-size:11px;min-height:42px; } }
`;
