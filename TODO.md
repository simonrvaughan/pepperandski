# TODO — PepperandSki

Outstanding work by phase. Agents: tick items when done, add notes where you stopped, and
add new items you discover. Permanent requirements are in AGENTS.md.

## Needed from Simon
- [x] Official piste map PDF supplied and converted locally (6000 × 3147 JPEG).
- [ ] Verify private browser image loading and marker placement; IndexedDB persistence implemented, not yet tested.
- [ ] Confirm whether the piste map may be published on a public website (ask Les 3 Vallées /
      the map publisher). Until then deploy only privately (password-protected Netlify site).
- [ ] Set restaurant priorities 2–11 (only Eagle Nest = 1 is set).
- [ ] Connect the repo to a Netlify site and choose the domain.

## Phase 1 – Core website
- [x] PepperandSki branding (logo, Alpine theme, light/dark), 8-item navigation.
- [x] Restaurant database: all 11 restaurants, numbered 1–11, facts with official/unverified/
      conflict status and source URLs (`src/data/restaurants.json`, `docs/DATA-STATUS.md`).
- [x] Eagle Nest highlighted everywhere (home card, eagle badge and marker, gold card border).
- [x] Individual restaurant pages with every brief field (unknowns shown as "Not yet known").
- [x] Favourites, visited, rating, notes, spend, day-plan shortlist (localStorage) + backup/restore.
- [x] Piste map viewer: pinch zoom, pan, wheel zoom, zoom buttons, reset, full screen,
      numbered/eagle markers anchored to image coordinates, hotel + La Croisette markers,
      labels, selection highlight, info panel, layer toggles.
- [x] Edit mode: tap-to-place markers, saved locally, exported as JSON.
- [ ] **Incorporate the original piste map** (blocked on the PDF; viewer shows a placeholder grid).
- [ ] **Position all 11 restaurant markers + hotel** on the real map, checked against official
      access info; copy the exported JSON into `restaurants.json` / `places.json`.
- [ ] Restaurant photos: obtain permission or take our own; meanwhile link to official galleries.
- [ ] Find official contact details still missing: Le Caribou (website/phone/menu), Chalet de la
      Marine (website/phone/menu/altitude), L'Alpage (location, description, menu).
- [ ] Resolve conflicts: Le 2800 altitude (2,800 vs 2,804 m), Maya Altitude altitude (2,400 vs
      2,300 m), Le Bouche à Oreille location (Roc des 3 Marches vs top of the Masse).
- [ ] Re-check opening hours that come from 2024/25 listings once 2026/27 listings are published.
- [ ] Protected admin area for editing restaurant data (needs real auth: Netlify Identity or
      Supabase; edit mode today is device-local and not protected).
- [ ] Photo uploads for Simon and Tara's own photos (needs storage; Phase 5 / Supabase).

- [ ] Verify eight provisional restaurant pins and La Croisette; position L’Alpage, Le Bouche à Oreille, La Ferme de Reberty and hotel after resolving access/location details.

## Phase 2 – Weather and webcams
- [ ] Coordinates for the 10 forecast locations (altitudes from the brief are approximate).
- [ ] Check Open-Meteo terms/attribution; extend `/api/weather` to hourly + multi-day, wind gusts,
      direction, visibility, cloud, sunshine, snowfall, snow depth, freezing level, precip
      probability, sunrise/sunset; model elevation vs location elevation; caching; stale flags.
- [ ] Weather warnings (Météo-France vigilance) if a permitted source exists.
- [ ] Weather dashboard page (French local time; forecasts vs observations clearly separated).
- [ ] Restaurant weather suitability score 0–100 with reasons / "insufficient information".
- [ ] Official webcam sources for the 8 areas (embed vs link per terms; capture/refresh time).
- [ ] Webcam and weather layers on the piste map.

## Phase 3 – Ski route planning
- [ ] Research and verify ski access for each restaurant (start from `accessReference`).
- [ ] Ski graph: nodes and directed lift/piste edges with full metadata (see AGENTS.md).
- [ ] Router over the graph (difficulty cap, exclude blacks, prefer blue/red, closed edges out).
- [ ] Return routes, last-lift times, recommended latest departure.
- [ ] Route overlays on the piste map.
- [ ] Investigate official lift/piste status feeds (les3vallees.com); else official links +
      manual status entry. Replace the `/api/lift-status` stub only with a real source.

## Phase 4 – Intelligent itinerary planning
- [ ] Day planner combining weather, priorities, visited, routes, hours, lift status.
- [ ] "Recommend the best day to visit this restaurant" (Eagle Nest first).
- [ ] Alternatives when conditions change; user approves before saving.

## Phase 5 – Mobile and deployment
- [ ] PWA manifest, icons, Add to Home Screen, service worker, offline map + data + menus.
- [ ] Test on iPhone (Safari) and desktop.
- [ ] Deploy to Netlify (private until map permission is confirmed); CI running build + tests.
- [ ] Deployment and maintenance docs.

## Engineering
- [ ] Unit tests for the map viewer maths, holiday dates and `routePlanner`.
- [ ] Linting/formatting (ESLint + Prettier) if wanted.
- [ ] Accessibility pass (contrast, keyboard, alt text).

## Done
- [x] 2026-12-06 Phase 1 core website (branch `claude/project-thread-4eyjqn`).
- [x] 2026-12-06 Repo scaffolded: Vite + React + TS, Netlify config, weather function, data tests.

## Phase 3 extension — Live PNS navigation
- [x] 2026-12-06 OSM import (Geofabrik + osmium in Actions) and Copernicus DEM elevations; directed graph
      (`public/data/ski-network.json`, report in `docs/SKI-NETWORK-REPORT.md`), licences in `docs/DATA-SOURCES.md`.
- [x] Directed Dijkstra routing, planning vs live modes, black excluded by default, red toggle, closures,
      stale/unknown status refused, manual closures, alternatives offered not applied.
- [x] Start points by search (villages, lifts, pistes, junctions, restaurants, coordinates), map click, GPS.
- [x] Leaflet geographic map with network, route, start/destination, position + heading, recentre/clear.
- [x] Named step list with turn directions from geometry, junction names, times, distances.
- [x] Navigate to here (piste map panel), Return to hotel, nearest restaurant/toilet/first aid/information, 112.
- [x] GPS tracking panel, map matching with ambiguity prompt, progression, advance warnings, arrival,
      rerouting after 3 reliable off-route fixes; simulation with pause/resume/restart/speed/wrong turn.
- [x] Browser voice (en-GB/fr-FR, voice choice, volume, rate, repeat, mute, French names).
- [x] PWA manifest + service worker (app, network data, visited tiles, last API responses).
- [x] 11 restaurants and hotel located (`src/data/nav-locations.json`); Maya Altitude via official access text.
- [ ] Field test on the iPhone in resort: GPS accuracy, map matching, voice through headphones.
- [ ] Live status: needs written permission or a licensed Skiplan feed (`docs/LIVE-STATUS.md`). Decision for Simon.
- [ ] Lift opening/last-lift times: not in OSM; only available with a permitted official feed.
- [x] Panorama route overlay (Navigate > Official piste map): thin-plate spline through 44 hand-read control points in src/data/panorama-calibration.json; held-out error ~100 px of 6000. Add more control points (Courchevel, Orelle, Saint Martin upper) to improve it.
- [ ] Facility opening hours: OSM `opening_hours` shown as text; not parsed into "open now".
- [ ] Native iOS companion (Capacitor + Swift) for audio ducking and background GPS: `docs/IOS-NATIVE.md`.
- [ ] Review derived station links in busy hubs (e.g. Val Thorens centre) against the official map.
- [ ] Wake Lock to keep the screen on during navigation.
- [x] Lift-to-lift instructions, route editor (remove stage, stops, wording) and saved routes (2026-12-06).
- [ ] Turn directions at lift exits come from mapped geometry; Simon recalls a left turn leaving Menuires where PNS says right. Check on the mountain; he can reword the step meanwhile.
