## 2026-12-06 — Simpler instructions, route editor and saved routes (Simon's feedback)

- Instructions now read lift to lift: one step per lift and one per ski stretch ("Leave the Menuires
  chairlift, turn right and ski to the Mont de la Chambre chairlift via Montagnette"). Short and unnamed
  sections are folded in; "Show every junction" keeps the detailed list. Voice uses the same steps.
- Edit route: remove a stage (route recalculates avoiding that lift or those pistes, with put back),
  add stops on the way, edit wording (shown and spoken as written).
- Save routes on the device (name, start, destination, stops, removed stages, wording, piste choices);
  open, update and delete them on the Navigate page. Included in the Settings backup.

## 2026-12-06 — Working ski navigation (planning routes) on real OSM data

- Imported the Three Valleys from OpenStreetMap (Geofabrik extract, osmium, GitHub Actions; Overpass was at
  capacity and the sandbox cannot reach either) plus Copernicus DEM GLO-30 elevations.
- Built a directed graph: 2,578 nodes, 4,482 edges (238 lifts, 3,110 piste sections), 3,787 facilities.
  Connections only via shared OSM nodes or documented station/merge rules; crossings never connect.
- New routing engine (`skiNetwork.ts`) and navigation module (`navigation.ts`), 41 tests incl. acceptance
  tests on the real network. Test A Reberty 2000 → Eagle Nest: ~1 h 03, 15.4 km via Doron, Mont de la
  Chambre, Deux Lacs and Moraine; Test B (no red) ~1 h 04 avoiding 4 Vents/Alpage reds.
- Rebuilt the Navigate page: searchable start/destination, Leaflet map, planning/live badge, steps, nearest
  buttons, Return to hotel, simulation, rerouting, voice. Piste map gets quick buttons and map switch.
- Live status: official site forbids extracting its data, so live routes are refused with an explanation.
- Settings: black excluded by default (migrated), red toggle, pace, voice, last start (device only).
- PWA manifest, icons and service worker for offline planning.

## 2026-12-06 — Navigation entry and voice test

Added restaurant-panel navigation link, destination preselection and browser speech test. Routing remains disabled until verified graph and live status are available. Native audio ducking and background GPS remain outstanding. CI pending.

## 2026-12-06 — Complete provisional restaurant markers

All eleven restaurants now have estimated panorama coordinates. Official reference maps: https://static.lesmenuires.com/files/foot-map-fr-en.pdf (restaurant numbers 28, 39, 38, 25, 32, 36) and https://static.lesmenuires.com/files/plan-station-menuires-hiver-fr-en.pdf (Reberty restaurant 7, hotel grid C3). These are not surveyed or independently validated image coordinates. Hotel remains unplaced. Tests outstanding.

## 2026-12-06 — Provisional map markers

Eight restaurant pins and La Croisette seeded from the annotated panorama and visible village labels. These are approximate, not independently verified. L’Alpage, Le Bouche à Oreille, La Ferme de Reberty and hotel remain unplaced. Private image persistence now uses IndexedDB. Build and tests outstanding.

## 2026-12-06 — Private piste map import

Added local browser image selection for the supplied converted map, without committing the artwork while redistribution permission is unknown. Marker editing requires a loaded map. Image is session-only; marker positions remain device-local. Build and tests not independently run in this environment.

# Pepper and Ski development log

Newest first. One entry per meaningful change; keep TODO.md in step.

## 2026-12-06 — Phase 1 core website
- Rebranded as PepperandSki (Ski · Eat · Explore): logo, Alpine light/dark theme, 8-item nav
- 11 restaurants researched from restaurant sites and official resort/tourist-office listings;
  every fact tagged official / unverified / conflict with its source (`docs/DATA-STATUS.md`)
- Eagle Nest (Le Caribou) highlighted throughout with an eagle badge and marker
- Restaurant list (search, filters) and detail pages; favourites, visited, rating, notes,
  spending and a day-plan shortlist in localStorage, with backup/restore in Settings
- Piste map viewer (own component): pan, pinch/wheel zoom, buttons, reset, full screen,
  anchored markers, hotel marker, info panel, edit mode to place markers and export JSON.
  Placeholder grid until the official PDF is supplied (`scripts/convert-piste-map.sh`)
- My holiday dashboard (countdown, trip facts, 11-restaurant challenge, notes, spending),
  Plan my day (start point + shortlist, no fixed itinerary), Weather/Webcams holding pages
- Removed placeholder Resorts / Ski routes / Route planner pages (replaced by the above)
- AGENTS.md now holds the brief's permanent requirements; TODO.md holds the five phases

## 2026-12-06 — initial scaffold
- Vite + React 19 + TypeScript app with pages: Home, Resorts, Restaurants, Ski routes, Route planner, Weather & lifts, Webcams
- Data files in `src/data/` with one placeholder record each, all `verified: false`
- Netlify config (SPA redirect, `/api/*` to functions, security headers)
- Functions: `weather` (Open-Meteo proxy, no key) and `lift-status` (stub, `live: false`)
- `npm test` validates data provenance and references
- AGENTS.md (shared Claude Code / Codex instructions), TODO.md, CLAUDE.md pointer

## 2026-12-06 — Less robotic voice
- Simon found the voice robotic. Safari lists Apple's novelty voices (Eddy, Flo, Grandma…) before Thomas, and pickVoice took the first fr-FR match. Added voiceScore/rankedVoices: natural/premium voices first, novelty voices last.
- Added a "Compare voices" panel (▶ Play / Use this per voice) and relabelled en-GB as "British English voice, French names" (lightest accent).

## 2026-12-06 — iPhone speech fix, Moira default
- Simon heard nothing on iPhone. Fixes: only cancel() when the synthesiser is busy (cancel on idle can swallow the next utterance on iOS), resume() before speaking, keep utterance references (iOS GC), set utterance lang to the chosen voice's lang, and prime speech with a silent utterance on the first tap so GPS-triggered instructions can play.
- Default voice is now Moira (Irish English) with lift/piste names in French (prefsVersion 4 resets voice choice once).

## 2026-12-06 — Piste-map look and official map route overlay
- Navigate map defaults to a "Piste map" style (snow-tinted OpenTopoMap relief, pistes by difficulty, black lift lines, names when zoomed in).
- Simon asked for the actual piste map: added "Official piste map" view. It draws the route on the user's privately loaded panorama (IndexedDB, never served by us) via a thin-plate spline (src/services/panorama.ts) through 34 lift-station points read by eye plus 10 existing restaurant markers. Leave-one-out median error ~100 px on a 6000 px image; outside the calibrated hull the UI warns. Always labelled approximate; GPS truth stays on the geographic map.
