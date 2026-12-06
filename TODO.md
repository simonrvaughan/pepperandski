# TODO — Pepper and Ski

Outstanding work, roughly in priority order. Agents: tick items when done, add notes
where you stopped, and add new items you discover. See AGENTS.md for rules.

## 0. Decisions needed (Simon)
- [ ] Which resorts are in scope for the first release?
- [ ] Confirm the stack (React + TypeScript + Vite on Netlify) or change it.
- [ ] Connect this repo to a Netlify site and choose the domain.

## 1. Verify data (nothing in `src/data/` is verified yet)
- [ ] Resorts: names, countries, base/top altitudes, coordinates, official links.
- [ ] Restaurant locations: name, resort, on-piste/village, coordinates, nearest piste. Check against the resort site or piste map and the restaurant.
- [ ] Restaurant menus and photos: obtain with permission, add to `public/menus/` and `public/restaurants/`.
- [ ] Complete ski routes: every lift and piste leg from a start point to each restaurant, with difficulty, checked against the current official piste map.
- [ ] Weather locations: coordinates and altitude for each resort's base / mid / summit.
- [ ] Webcams: official image and page URLs, and whether embedding is allowed.
- [ ] Piste and resort maps for `public/maps/` (check licensing).
- [ ] Remove the "(placeholder)" records once real data is in.

## 2. Verify and build live data integrations
- [ ] Weather: `/api/weather` proxies Open-Meteo (no key). Confirm its terms and attribution, add the attribution to the UI, add caching, and decide whether to add forecasts/snow depth.
- [ ] Lift status: `/api/lift-status` is a **stub**. Find a provider or official per-resort feed, confirm terms, implement, and set `live: true` only when real.
- [ ] Webcams: decide embed vs link; check refresh rates and terms.
- [ ] Add environment variable names to `.env.example` and Netlify for any keys.

## 3. Features
- [ ] Route planner: real routing over a lift/piste graph (currently filters pre-written routes by difficulty).
- [ ] Map view of restaurants and routes (choose a map library; check tile licensing).
- [ ] Resort detail page combining restaurants, routes, weather, lifts and webcams.
- [ ] Restaurant detail page with menu and photos.
- [ ] Search / filter restaurants (cuisine, on-piste, price).
- [ ] Offline-friendly / PWA for use on the mountain.

## 4. Engineering
- [ ] Netlify deploy previews; add `npm run build && npm test` as CI (GitHub Actions or Netlify).
- [ ] Unit tests for `services/routePlanner.ts` and the functions.
- [ ] Linting/formatting (ESLint + Prettier) if wanted.
- [ ] Accessibility pass (contrast, keyboard, alt text).

## Done
- [x] 2026-12-06 Repo scaffolded: Vite + React + TS app, pages for every feature, placeholder data with provenance fields, weather function (Open-Meteo), lift-status stub, data tests, AGENTS.md/TODO.md/DEVLOG.md.
