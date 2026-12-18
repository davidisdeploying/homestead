# Homestead

Homestead is a self-hosted house-hunting workspace. A browser extension captures
listings from Zillow and Redfin; Homestead archives each capture immutably as
source evidence, normalizes it into a comparable property database with capture
lineage, price and tax history, schools, and media, and pairs that with a private
finance dashboard so an offer can be weighed against real affordability.

Because listings are edited and pulled by their sites, the immutable capture
generations matter as much as the normalized view: the database can always be
rebuilt from them, and a delisted property keeps its evidence.

## Interface

Homestead Glass uses a map-first Properties workspace with floating translucent
navigation and detail sheets. Light, Dark and System appearance choices persist in
this browser and also apply to the full-screen reader. Properties is the initial
landing section; the current section survives reloads within the session.

Properties search covers the tracked address, city and notes. Status, price and
bedroom filters update the card list and map together; sort, fit-to-properties and
zoom controls support the search. Selecting a card or pin opens the same detail
sheet, with the existing captured photos, facts, history and evidence. Directions
and Open in Apple Maps are explicit outbound links for the selected home; the
web map remains Leaflet/OpenStreetMap and requires no Apple credentials.

Manual properties stay in the list until a location is available from a capture;
missing coordinates never create a marker at zero. Add/edit forms and removal
confirmation preserve the existing property schema and capture retention policy.
No preview sample data belongs in the live store.

Implementation: `glass.jsx` owns appearance and icons, `glass_styles.mjs` owns
shared tokens/layout, `properties_workspace.jsx` owns map/list/detail interactions,
and `property_workspace_logic.mjs` owns testable filtering and link/coordinate logic.
Run `npm run test:workspace` alongside the existing JavaScript suites.

## Running this

A Python server plus a small JS build, with a browser extension loaded
separately.

```sh
npm ci && npm run build
python3 server.py
npm run test:reader && npm run test:scout
python3 -m unittest discover -s . -p "test_*.py"
```

Nothing personal is repository content. Runtime state lives outside the tree at
`/var/lib/homestead` under a dedicated service account: `finance.db`, captured
listings, the content-addressed media archive, and `cf-backups/` are all
gitignored. The finance module ships schema and loaders only — no data.

`extension/` loads unpacked in a Chromium browser and captures listings into the
running server.

`scripts/deploy.sh` is the deploy path and is host-guarded on purpose; it
refuses to run anywhere but the deployment host.

## Repository and deployment

This is Homestead's canonical application repository. It is built on Alpha and served
only on loopback behind the `edge` Cloudflare tunnel and Access policy.

Private runtime state and finance data are not repository content. They live at
`/var/lib/homestead` under the dedicated `homestead` service account. The finance
API exposes only the aggregate dashboard payload; it never returns raw accounts,
transactions, statements, or imported files.

Until Monarch restores its official MCP connector, the Overview can record a
manually confirmed New Home goal snapshot through
`POST /api/finance/goal-snapshot`. The route accepts only the displayed goal
amount, target, target month, monthly contribution, and status. It stores a
timestamped SHA-256 receipt and never receives or stores Monarch credentials.
Monarch remains the system of record; this endpoint updates only Homestead's
private lens.

Listing imports keep two private representations under `/var/lib/homestead/listings`:
immutable JSON capture generations are the source evidence, while `listings.sqlite3`
normalizes canonical properties, capture lineage, facts, media, price/tax events,
schools, and attribution for comparisons and future AI analysis. The database can be
rebuilt from the JSON generations. `/api/listings/compare` exposes the current
comparison matrix behind the existing Cloudflare Access gate.

The Properties map shows only captured listings linked to a property currently in the
tracking list. Removing a tracked property immediately removes its map pin; saved
capture evidence is retained separately unless an explicit archive reset is requested.
A reset must include both the listing database and JSON generations so backfilling
cannot restore the removed records, plus the associated archived media.

Eligible listing photos, floor-plan images, and direct videos are downloaded during
save into a content-addressed archive at `listings/media/sha256/`. Identical bytes are
stored once even when they appear in multiple captures or listings. SQLite records the
source URL, capture position, SHA-256, MIME type, byte count, and archive status;
`/api/listings/media/<sha256>` serves the verified private copy. Downloads are limited
to approved Zillow/Redfin media hosts, 80 items, 25 MB per asset, and 300 MB per capture.
Interactive 3D applications retain their source metadata and links; downloadable
preview images are archived, but Homestead does not attempt to clone the hosted app.

Build with `npm ci && npm run build`. The system service runs the deployed copy at
`/opt/homestead`.

## Deploy on Scalar

From a clean, committed checkout:

```sh
cd ~/homestead
./scripts/deploy.sh
```

The script rebuilds and syntax-checks the app, stages only the runtime allowlist,
refuses private or mutable data, moves the current runtime to a timestamped rollback
directory, restarts the service, and restores the prior runtime automatically if the
health or derived API canaries fail. It never prunes rollback directories.


## Showing day

In Properties, choose **Plan showing day**, select currently tracked homes and pick an explicit date (Next Saturday/Next Sunday shortcuts use America/Chicago). Set a preferred window, drag/reorder stops or use arrows, and add questions/visit duration. Save, then Copy request, Share request (where supported), or Print / Save PDF for your agent. Native sharing leaves recipient selection and sending to the user. No request is sent by saving, copying or printing; users manually record requested/confirmed/unavailable status. Changing the day explicitly resets date-specific appointments. Unavailable stops stay in the plan but are omitted from the request; untracking removes the stop. Missing coordinates remain a list stop without a pin. Property notes, finance and household documents never enter the handoff automatically.

One showing-day draft is stored with household state. Only active property IDs are retained; addresses/source facts resolve from the active property list. Navigation preserves manual order without estimating drive times. Google full-route links are offered through four homes, retaining individual links for larger plans. Apple uses unified directions URLs; per-stop links remain available. No routing key, automatic booking, public share URL or agent contact is required.

### State revision contract

`GET /api/state?key=...` returns the existing body plus a strong `ETag` and `Cache-Control: no-store`. `PUT /api/state` keeps `{key,value}` and requires that exact revision in `If-Match`: missing revision returns 428, stale revision returns 409, and a successful response supplies the new ETag. Read/compare/write is serialized within the origin process and writes remain atomic with private backups. Existing data needs no migration; old open clients must reload before saving. The UI preserves the unsaved showing draft on conflict and offers a preview to copy before reloading. Do not retry a stale whole-state write automatically.

Checks: `npm run test:showing`; `python3 -m unittest test_state_revisions`; existing JS/Python suites and production build. Print styles render only the chosen request, never the rest of the app. Bright blue outlined map markers are intentionally opaque; selected markers use yellow and a raised outline for map contrast in both appearances.

## Tracked-listing updates and email

The shared **Listing updates** control shows meaningful source-reported price and market-status changes for currently tracked properties. First observations establish a quiet baseline. Read/unread state is shared across devices. Removing a home stops future monitoring and cancels unsent mail; retained capture/inbox history does not re-enroll it. Status is separate from the household's Watching/Tours/Offers workflow and Journey. A pending/sold/off-market report adds a reconfirm-availability warning to property details and showing stops without cancelling or changing the appointment.

The monitor reads immutable capture facts and exact-sender Scout email sightings. It never crawls listing pages, resolves opaque tracking links, or infers sold from missing/error/stale data. Saved-home alerts must be enabled with the provider. Redfin favorites email was verified enabled during setup. Email is checked every five minutes (up to twenty seconds jitter); a fenced one-minute monitor worker reconciles available observations and dispatches eligible new events. Open Homestead views refresh every minute. Provider delivery and unsupported templates can delay or omit changes, so this is not a complete or instantaneous MLS feed. Captures refresh when explicitly captured again.

Verified Redfin status inputs added2026-10-18: `Sold/Pending/Contingent in <area>: <street> and <N> more updates` applies only to the single exact-address matching card. A `Sold - Last Listed at $...` card provides Sold status, not a sale price/current asking price. Four real status messages were inspected read-only; public fixtures retain observed syntax with fictional values. Recommendation cards remain excluded, and no subject status propagates to neighboring cards. Zillow's existing explicit For sale/Pending/Sold labels remain supported. Other structured statuses can arrive through explicit captures. Unknown fields do not clear known facts.

A distinct Gmail message now has a distinct immutable Scout sighting even if its card repeats an older value. Replaying that same message/card is still deduplicated. This preserves genuine A→B→A price changes; the monitor's semantic comparison suppresses unchanged repeated cards. Discovery/capture promotion boundaries are unchanged.

### Private state, email and API

`HOMESTEAD_DATA_DIR/monitor/monitor.sqlite3` owns subscriptions, source-specific baselines, evidence dedup, durable events/read state and the outbox. It is separate from the rebuildable listing index. `monitor/config.json` contains private approved recipients and enable watermark. Credential material stays outside application state/reverse backups at `/data/standby/scalar/secrets/homestead-monitor-mail/token.json`; `HOMESTEAD_MONITOR_MAIL_TOKEN` overrides that path for isolated testing. OAuth client defaults to the existing installed-app client JSON, read-only; its Scout read token is never reused or expanded. Both paths can be overridden with explicit `HOMESTEAD_MONITOR_MAIL_*` environment variables. Every recipient is allowlisted at the send adapter.

The mail adapter requests exactly `gmail.send`, with a separate offline refresh token, state and PKCE validation. The existing Google OAuth project currently appears as `rclone`; user consent must review that name and the send-only scope. Authorize only while the user is present, through `monitor_mail.authorize(client_path,new_send_token_path,port=...)` and its loopback `/start` route. Keep client/token contents and OAuth codes out of output. The module refuses broader scopes, non-send token replacement, redirects and header/recipient injection. Do not weaken the Scout GET-only client or reuse its mutable token.

Enable email only after authorization and an approved setup delivery. New events after a fixed enable watermark are queued, avoiding historical floods. V1 emails each meaningful status/asking-price change; no digest is implemented. Pause/enable is available in the inbox. Pausing cancels unsent mail; re-enabling starts from the new current watermark. Failed deliveries retain the inbox event. Definite transient errors retry with bounded delay/attempts. Timeout/disconnection or an interrupted in-flight send is marked delivery-uncertain and never retried automatically. Message-ID is correlation, not a Gmail exactly-once guarantee.

- `GET /api/notifications`: no-store event/inbox/coverage and redacted mail state; never recipients, tokens, raw mail, financial or personal notes.
- `POST /api/notifications/read`: `{ids:[eventId]}` or `{all:true}`, durable shared read state.
- `POST /api/monitor/check`: refresh supported local observations only; no page fetch or email send.
- `POST /api/monitor/email`: `{enabled:boolean}`, private configuration under the coordination lock; no recipient editor/public recipient input.

The worker requests reconciliation through the loopback origin API; it does not open source SQLite stores, whose read-only WAL connections may need transient sidecars. It then revalidates current membership under the shared lock before delivery. Its filesystem write allowance remains limited to monitor state and the dedicated send-token directory.

One cross-process flock serializes accepted household-state changes, membership reconciliation and the final outbound provider handoff. SQLite event/outbox operations are transactional. The worker queues all events after the fixed watermark idempotently, making a crash between detection and queueing recoverable. Interrupted sending is never silently replayed. User-facing read/check routes cannot send email.

### Operations

Tensor user units `tensor-primary-homestead-monitor.service`/`.timer` are fenced like the existing primary services. The origin keeps its loopback/network restrictions; only the separate bounded worker reaches Gmail. Source definitions are in `deploy/`. Worker output is counts/status only; credential/recipient/provider receipt details remain private. Disable the timer to stop checks; pause email to retain in-app monitoring without mail. Stop both monitor and origin before code rollback across the shared schema/lock boundary, retain private monitor state, and restore only the prior immutable release pointer. Never reset finance/listing/state stores as part of monitor rollback.

Run `python3 -m unittest discover` against an isolated temporary `HOMESTEAD_DATA_DIR`, plus existing JS tests/build. Core, feed/API, sender mocks and observed-source fixture tests cover silent baselines, repeat/old/missing/ambiguous evidence, source conflicts, no false sold, real oscillations, removal, cross-device reads, cancellation, failure/uncertain delivery and private data exclusion.


Latest explicit source asking prices are a read-only display projection over current tracked homes. Cards, map pins, price filters/sorting, detail summary and showing-day rows share that projection. The captured facts/history and saved household notes/workflow remain intact. The newest dated valid price wins across sources; equal-time conflicting prices keep the saved price with a warning. Older/unknown/zero prices cannot erase newer facts. A manually edited asking price is dated and wins until newer source evidence arrives; saving other details never silently copies a projected price into saved state. Provider delivery still limits freshness; more frequent inbox reads do not crawl pages or force provider messages.
