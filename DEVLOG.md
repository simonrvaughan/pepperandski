# Pepper and Ski development log

Newest first. One entry per meaningful change; keep TODO.md in step.

## 2026-12-06 — initial scaffold
- Vite + React 19 + TypeScript app with pages: Home, Resorts, Restaurants, Ski routes, Route planner, Weather & lifts, Webcams
- Data files in `src/data/` with one placeholder record each, all `verified: false`
- Netlify config (SPA redirect, `/api/*` to functions, security headers)
- Functions: `weather` (Open-Meteo proxy, no key) and `lift-status` (stub, `live: false`)
- `npm test` validates data provenance and references
- AGENTS.md (shared Claude Code / Codex instructions), TODO.md, CLAUDE.md pointer
