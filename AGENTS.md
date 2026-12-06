# AGENTS.md — PepperandSki

Shared instructions for any coding agent (Claude Code, Codex, others) and for people.
Read this file and `TODO.md` before starting work. Keep both up to date as you go, so
another agent can pick up exactly where you stopped. These are the **permanent
requirements**; the phased task list lives in `TODO.md`.

## What the project is

**PepperandSki — Ski · Eat · Explore.** A personal, interactive ski-holiday planner for
Simon and Tara Vaughan, starting with Les Trois Vallées (France) and built so other
resorts can be added later without a redesign. It combines the official piste map,
mountain restaurants, ski routes, mountain weather, live lift/piste status, webcams and
day itineraries. It must work well on an iPhone, on the mountain, with poor reception.

### Holiday facts (from Simon's brief)
- Les Menuires; Belambra Neige et Ciel, half board. Holiday 9–16 Jan 2027, skiing 10–15 Jan 2027.
- Full Three Valleys pass. Preferred areas: Les Menuires, Val Thorens, Saint-Martin-de-Belleville,
  Méribel, Méribel-Mottaret. **Not interested in Courchevel restaurants.**
- Default start point: Belambra Neige et Ciel. Alternative: La Croisette, Les Menuires.
- These live in `src/data/holiday.json` and `src/data/places.json`.

### Non-negotiables
1. **Eagle Nest.** Le Caribou (Val Thorens) is the family's number-one restaurant, nickname
   "Eagle Nest". Show it as **🦅 Eagle Nest (Le Caribou)**, prominently, with an eagle map
   marker. Keep "Le Caribou" as the official name for search, booking and navigation.
2. **The 11 restaurants keep their numbers 1–11** (they match the piste-map markers). Visited
   restaurants are never removed from the map.
3. **No fixed daily itinerary.** Never assign restaurants to days in advance. Plans are
   suggested close to the date from real forecasts and live conditions, and the user must
   approve a plan before it is saved.
4. **Never fabricate** restaurant facts, weather, lift/piste status or routes. Unknown is
   `null` and shown as "Not yet known". Unverified data is always labelled.
5. **Never present an unverified or closed route as safe or navigable.** Recommendations
   are advice, not guarantees of safety.
6. **The piste map is the official Les 3 Vallées artwork** (`plan-3-vallees-pdf.pdf`), not a
   road map. Markers are positioned on the image (fractions of width/height), never by
   linearly projecting GPS onto the panorama. The Navigate "Official piste map" view uses the
   hand-calibrated non-linear mapping in `src/services/panorama.ts` and must always say it is
   approximate; exact GPS stays on the geographic map. Check the map's redistribution permission before any
   public deployment (`publishingPermission` in `src/data/piste-map.json`).
7. Mobile first: large touch targets (≥44 px), works one-handed with gloves off, light and
   dark modes, French local time (Europe/Paris) for mountain conditions.
8. No private API keys in frontend code. Third-party calls go through Netlify functions.

### Design
Premium personal mountain guide, not a generic travel site. Deep Alpine blue, snow white,
subtle forest green, warm natural colours; clean typography; large controls. Theme
colours are CSS variables in `src/styles.css` (light + dark). Main navigation, in order:
HOME · PISTE MAP · RESTAURANTS · WEATHER · WEBCAMS · PLAN MY DAY · MY HOLIDAY · SETTINGS.

### Feature requirements (summary; detail in the brief, phases in TODO.md)
- **Restaurant pages**: official name, nickname, photos, description, resort/sector, altitude,
  GPS, map position, nearest lift and pistes, difficulty, ski access, route from and back to
  Les Menuires, alternatives, website, phone, email, reservations, menu, prices, hours, indoor
  seating, terrace and orientation, sunny/poor-weather suitability, estimated cost, priority,
  favourite, visited, personal notes and rating, date checked, source URLs.
- **Piste map**: pinch zoom, pan, full screen, zoom buttons, reset, numbered markers 1–11,
  eagle marker, hotel marker, names, selection highlight, info panel (photo, name, description,
  opening status, weather, menu, ski route, add to day plan, mark visited, reserve). Later
  overlays: routes, lift status, piste closures, webcams, weather points. Admin marker editing.
- **Routing (Phase 3)**: graph of nodes (lifts, junctions, restaurants, access points) and
  directed edges (lifts and pistes) with name, type, direction, difficulty, travel time,
  status, closing time, season, source, verification status. Exclude closed edges; respect
  ability; option to exclude blacks; prefer blue/red. No road routing.
- **Weather (Phase 2)**: Open-Meteo (check terms) per sector and altitude; links to Météo-France,
  Snow-Forecast, les3vallees.com. Show issue time, last update, source, elevation; distinguish
  forecast from observation; never invent missing variables. Restaurant suitability score
  0–100 with reasons, or "insufficient information".
- **Lift/piste status (Phase 3)**: only from an official or permitted feed; otherwise link to
  official pages and allow manual updates. Green open, red closed, amber scheduled/uncertain,
  grey unknown. Unknown never means open.
- **Webcams (Phase 2)**: official sources, capture and refresh times, selectable from the map.
- **Planner (Phase 4)**: date, times, start point, area, coffee/lunch/drinks stops, max difficulty,
  max travel time, preferred/excluded restaurants; "Recommend the best day to visit this
  restaurant" (Eagle Nest first); alternative plans.
- **My holiday**: countdown, accommodation, dates, saved/visited/remaining/favourite restaurants,
  "11 restaurants to explore" challenge, plans, weather outlook, notes, spending.
- **Admin**: add/edit/delete restaurants, priorities, nicknames, photos, menus, prices, hours,
  marker positions, routes, weather locations, webcams, resorts, verification, data sources.
- **PWA/offline (Phase 5)**: Add to Home Screen, offline map, restaurant info, saved routes,
  menus where permitted, last weather marked with its age.

## Stack

- React 19 + TypeScript, built with Vite. Routing: `react-router-dom`.
- Hosted on Netlify. Build config in `netlify.toml` (publish `dist/`).
- Server-side code in `netlify/functions/` (TypeScript, Web `Request`/`Response` handlers).
  Browser code calls `/api/<name>`; `netlify.toml` redirects those to the functions.
- Node 22. Data lives in `src/data/*.json`; personal data in localStorage
  (`src/state/userData.ts`). Optional Supabase sync is a later decision.
- Live navigation map: Leaflet (`src/components/GeoMap.tsx`) over OSM / OpenTopoMap tiles, with the
  ski network drawn from our own imported data. Loaded lazily with the Navigate page.
- Unit tests: Vitest (`tests/*.test.ts`) for routing/navigation; `node --test` for data files.
- PWA: `public/manifest.webmanifest`, `public/sw.js` (registered in production only).
- Piste map viewer is our own component (`PisteMapViewer.tsx`, pointer events + CSS
  transforms, no dependency). If the converted map is too large for one image, switch to
  tiles (e.g. OpenSeadragon/DZI) and keep the same fractional marker positions.

## Layout

```
src/
  App.tsx              routes
  types.ts             data types (Fact<T>, Restaurant, Place, PisteMapConfig, …)
  components/          Layout, PisteMapViewer, RestaurantPanel, FactRow, NumberBadge, …
  pages/               one file per page
  data/                JSON data + index.ts (typed exports, displayName)
  services/            API wrappers and pure logic (weather, liftStatus, routePlanner, holiday)
  state/userData.ts    localStorage store: favourites, visits, notes, settings, marker edits
  services/skiNetwork.ts   graph loading, map matching, directed Dijkstra (planning/live), nearest facility
  services/navigation.ts   instructions, turn directions, voice phrases, progression, rerouting, simulation
  services/locations.ts    searchable start/destination index; services/voice.ts browser speech
  data/nav-locations.json  checked GPS positions of the numbered restaurants and the hotel
netlify/functions/     weather.ts (Open-Meteo proxy), lift-status.ts (no permitted feed: live:false)
public/data/ski-network.json  generated routing graph (ODbL), fetched at runtime and cached offline
data/osm/              raw OSM extract + DEM elevations (gzipped), committed by the import workflow
public/                maps/, restaurants/, menus/, icons/
scripts/               convert-piste-map.sh, data-report.mjs
docs/DATA-STATUS.md    generated table of verified/unverified restaurant facts
tests/                 node --test data checks
```

## Commands

```
npm install
npm run dev          # local dev server (Vite). For functions locally: npx netlify dev
npm run build        # typecheck + production build into dist/
npm test             # data validation tests
npm run data-report  # regenerate docs/DATA-STATUS.md after editing restaurant data
scripts/convert-piste-map.sh plan-3-vallees-pdf.pdf   # PDF -> public/maps/plan-3-vallees.jpg
npm run build-network  # data/osm/*.json.gz -> public/data/ski-network.json + docs/SKI-NETWORK-REPORT.md
```

Refreshing OSM data: run the "Import ski network (OSM + elevation)" GitHub Action (workflow_dispatch,
or push a change to `scripts/import-ski-network.mjs`). The sandbox used by cloud agents cannot reach
Overpass or Geofabrik; Actions can. It commits `data/osm/*.json.gz` to the branch. Then run
`npm run build-network` locally and commit the regenerated graph and report.

Run `npm run build` and `npm test` before every commit. Both must pass.

## Data rules (important)

- **Never invent facts.** Names, locations, menus, prices, routes, lift names, webcam URLs and
  altitudes must come from a primary source (restaurant, resort/tourist office, official map).
- Restaurant facts are `Fact<T>` objects: `{ value, status, source?, note? }`.
  - `official`: from the restaurant's own site or an official resort / tourist-office listing.
  - `unverified`: secondary source (directories, ski guides), an older season's listing, or
    Simon's brief. Must carry a `note` when the reason isn't obvious.
  - `conflict`: official sources disagree; `note` says how.
  - Unknown: `null`. Never an empty string or a guess.
  - `source` is a key into the record's `sources` map of URLs.
- Record-level `verified` stays `false` until a person has checked the record in person or
  directly with the restaurant; then `source` and `lastChecked` are required (tests enforce).
- Opening hours from a previous season are `unverified` with a note.
- Regenerate `docs/DATA-STATUS.md` (`npm run data-report`) when restaurant data changes.
- Map positions are `{ x, y }` fractions (0–1) of the piste map image.
- Images and menus go in `public/…` with lowercase-hyphenated names, only with permission
  to use them; until then link to the restaurant's own gallery (`photoGalleryUrl`).

## Live data and secrets

- API keys go in Netlify environment variables (names in `.env.example`), never in the repo
  or browser code. Third-party APIs are called from Netlify functions.
- Each integration states in its file header whether it is live or a stub, and its provider.
  Stubs return `live: false`. Show data age and source; mark stale data.
- Respect each provider's terms, attribution and rate limits; cache in the function.

## Working conventions

- Work on a branch and open a PR for review; small, focused commits with clear messages.
- Log each meaningful change in `DEVLOG.md` (newest first, `## YYYY-MM-DD` headings).
- When you finish or stop a task, update `TODO.md`: tick it, or note where you left off.
- Preserve working features. Build incrementally and test each feature (including on a
  phone-sized viewport).
- Prefer plain CSS in `src/styles.css` until there is a reason for more.
- Don't add dependencies without a reason noted in the commit message.

## Navigation engine rules (implemented 2026-12-06)
- Data: OpenStreetMap pistes/lifts/facilities (ODbL, attribution always visible), Copernicus DEM
  elevations. Connection rules and speed assumptions: `docs/DATA-SOURCES.md`. Never add a connection
  by hand without a source; never reverse a piste to "fix" data — exclude and report it.
- Planning routes (default) ignore status and must always show the PLANNING badge. Live routes need
  a fresh (≤15 min) official "open" for every lift and piste. There is no permitted feed yet
  (`docs/LIVE-STATUS.md`), so live routes are refused with an explanation.
- Preferences: black excluded by default, red allowed by default (Settings and Navigate). A route
  that needs an excluded difficulty is never returned silently; the UI offers it as a one-off.
- Start/end access legs (village, hotel, restaurant to the nearest piste) are straight-line estimates
  and labelled as such. Lifts are never boarded mid-span.
- iPhone audio ducking/background GPS need a native app: `docs/IOS-NATIVE.md`.

## Live PNS navigation (Phase 3 expanded)
- User-initiated browser geolocation watch on HTTPS; use OS fused GPS/Wi-Fi/cellular positioning, display accuracy and fix age, stop tracking on request. Keep fixes on device by default. No promise of background tracking on iOS.
- Navigate from current position or manual start to a restaurant, hotel, lift or other mapped destination. Quick nearest reachable restaurant, toilet, first aid and information buttons. Rank by feasible network travel time, not straight-line distance. Include facilities beyond the 11 favourites.
- Black pistes excluded by default; independent red exclusion toggle; green/blue remain eligible. Never silently relax exclusions. Directed verified ski graph with lift direction, piste geometry, permitted walking links, closures, last lift times and source timestamps. Unknown or stale status cannot be treated as open. No off-piste shortcuts.
- Match location to geographic graph with accuracy/confidence checks; ask user to select a known junction when ambiguous. Use separate geographic map and manually calibrated panorama route overlays; never linearly project GPS onto illustrated map. Re-route only on reliable fixes; show ordered named lifts/runs, difficulty, estimated time and distance where supported. Offline cached graph and status age; no confirmed route when current status unavailable. First aid shortcut is not emergency dispatch; show 112 for emergencies. No interaction while skiing.
