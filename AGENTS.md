# AGENTS.md — Pepper and Ski

Shared instructions for any coding agent (Claude Code, Codex, others) and for people.
Read this file and `TODO.md` before starting work. Keep both up to date as you go, so
another agent can pick up exactly where you stopped.

## What the project is

Pepper and Ski is a ski and dining guide website: where to eat on and around the
mountain, how to ski there, and the conditions on the day.

Features (scaffolded unless stated otherwise in `TODO.md`):
- **Resorts**: basic resort facts (altitudes, country, links).
- **Restaurants**: on-piste and village restaurants, with photos (`public/restaurants/`) and menus (`public/menus/`).
- **Ski routes**: lift + piste sequences, usually ending at a restaurant.
- **Route planner**: "how do I ski to this restaurant at my level?"
- **Weather**: current conditions per resort location (via `/api/weather`).
- **Lift status**: open/closed lifts per resort (via `/api/lift-status`, **stub**).
- **Webcams**: resort webcam images and links.
- **Maps**: piste and resort maps in `public/maps/`.

## Stack

- React 19 + TypeScript, built with Vite. Routing: `react-router-dom`.
- Hosted on Netlify. Build config in `netlify.toml` (publish `dist/`).
- Server-side code in `netlify/functions/` (TypeScript, Web `Request`/`Response` handlers).
  Browser code calls `/api/<name>`; `netlify.toml` redirects those to the functions.
- Node 22. No backend database yet; data lives in `src/data/*.json`.

This stack was proposed at project start and is not set in stone. Record any change here.

## Layout

```
src/
  App.tsx            routes
  main.tsx           entry
  types.ts           data types (all records extend Provenance)
  components/        shared UI (Layout, Card, VerifiedBadge)
  pages/             one file per page/route
  data/              JSON data + index.ts (typed exports)
  services/          client-side API wrappers and pure logic
netlify/functions/   weather.ts (Open-Meteo proxy), lift-status.ts (stub)
public/              maps/, restaurants/, menus/, icons/
tests/               node --test data checks
```

## Commands

```
npm install
npm run dev         # local dev server (Vite). For functions locally: npx netlify dev
npm run build       # typecheck + production build into dist/
npm test            # data validation tests
```

Run `npm run build` and `npm test` before every commit. Both must pass.

## Data rules (important)

- **Never invent facts.** Restaurant names, locations, menus, prices, ski routes, lift
  names, webcam URLs and resort altitudes must come from a primary source (resort
  website, official piste map, the restaurant itself).
- Every record has `verified`, `source` and `lastChecked`. A record is only
  `verified: true` once a person has checked it, and then `source` and `lastChecked`
  are required (the tests enforce this).
- Placeholder records are named "(placeholder)" and keep `verified: false`.
  Remove them once real data replaces them.
- The UI must show unverified data as unverified (`VerifiedBadge`). Do not hide it.
- Coordinates are WGS84 decimal degrees `{ "lat": .., "lon": .. }`; altitudes in metres.
- Images and menus go in `public/…` with lowercase-hyphenated file names; record
  their file name in the JSON, not a full URL. Check we have the right to use any image.

## Live data and secrets

- API keys go in Netlify environment variables (names listed in `.env.example`), never
  in the repo or in browser code. Third-party APIs are called from Netlify functions.
- Each integration states in its file header whether it is live or a stub, and its
  provider. Stubs return `live: false`.
- Respect each provider's terms, attribution and rate limits; cache in the function.

## Working conventions

- Small, focused commits on `main` with clear messages. Use a branch + PR for larger
  or risky changes.
- Log each meaningful change in `DEVLOG.md` (newest first, `## YYYY-MM-DD` headings).
- When you finish or stop a task, update `TODO.md`: tick it, or note where you left off.
- Keep pages mobile-friendly; most use is on a phone on the mountain.
- Prefer plain CSS in `src/styles.css` until there is a reason for more.
- Don't add dependencies without a reason noted in the commit message.
