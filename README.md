# Pepper and Ski

A ski and dining guide: restaurants on and around the mountain, ski routes to reach
them, a route planner, and the day's weather, lift status and webcams.

**Status: early scaffold.** All data in `src/data/` is placeholder and unverified,
and lift status is a stub. See [TODO.md](TODO.md).

## Run it

```
npm install
npm run dev       # http://localhost:5173
npm run build     # production build into dist/
npm test          # data checks
```

To run the Netlify functions locally (weather, lift status): `npx netlify dev`.

## Deploy

Netlify builds from this repo using `netlify.toml` (`npm run build`, publish `dist/`,
functions in `netlify/functions/`). Set any API keys as Netlify environment variables
(see `.env.example`).

## Working on it

Instructions for people and coding agents (Claude Code, Codex) are in
[AGENTS.md](AGENTS.md). Outstanding work is in [TODO.md](TODO.md); the change history
is in [DEVLOG.md](DEVLOG.md).
