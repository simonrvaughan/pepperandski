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
