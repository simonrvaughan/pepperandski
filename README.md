# PepperandSki

**Ski · Eat · Explore.** A personal Three Valleys ski-holiday planner: the official piste
map with numbered restaurant markers, a page for each of our 11 mountain restaurants
(with 🦅 Eagle Nest first), favourites and visits, and, in later phases, mountain weather,
webcams, live lift status, verified ski routes and day plans.

**Status: Phase 1.** Restaurant data is researched from official sources and labelled
(official / unverified / conflicting); see [docs/DATA-STATUS.md](docs/DATA-STATUS.md).
The official piste map isn't loaded yet (placeholder grid). Weather, webcams, routes and
lift status are not live. See [TODO.md](TODO.md).

## Run it

```
npm install
npm run dev       # http://localhost:5173
npm run build     # production build into dist/
npm test          # data checks
```

To run the Netlify functions locally (weather, lift status): `npx netlify dev`.

## Adding the piste map

```
scripts/convert-piste-map.sh ~/Downloads/plan-3-vallees-pdf.pdf
```

Then put the printed `image`, `width` and `height` into `src/data/piste-map.json`, turn on
edit mode in Settings, place each marker on the Piste map page, and copy the exported
JSON into `src/data/restaurants.json` / `places.json` (`mapPosition`).

## Deploy

Netlify builds from this repo using `netlify.toml` (`npm run build`, publish `dist/`,
functions in `netlify/functions/`). Set API keys as Netlify environment variables (see
`.env.example`). Keep the site private until publishing permission for the piste map is
confirmed.

## Working on it

Instructions for people and coding agents (Claude Code, Codex) are in
[AGENTS.md](AGENTS.md). Outstanding work is in [TODO.md](TODO.md); the change history
is in [DEVLOG.md](DEVLOG.md).
