# Live lift and piste status: findings (2026-12-06)

## Official source
- Les 3 Vallées publishes lift and slope status per resort at
  https://www.les3vallees.com/en/live/lifts-and-trails-opening (and `/les-menuires`, `/val-thorens`,
  `/meribel`, `/courchevel`, `/orelle`). Each lift shows a state ("Opened", "Closed", "Forecast",
  "Closed (off season)") and its opening and closing times, e.g. MENUIRES 09:00–16:40; groomed
  trails are marked. This covers open/closed lifts and pistes, scheduled times and last-lift times.
  Weather/wind closures appear only as a closed state; the reason is not given.
- The official apps link to Skiplan (Cronos Technologies), which appears to be the data provider.
  No public API or open-data feed was found. transport.data.gouv.fr only lists urban cable transport.

## Licence
- The site's conditions of use say: "It is forbidden to extract or reuse a qualitatively or
  quantitatively substantial part of the databases", including for private purposes, and allow
  only strictly personal, non-commercial use of the site.
- PNS therefore does **not** scrape the page. `/api/lift-status` returns `live: false` and the app
  shows the official links. A live feed needs written permission from Les 3 Vallées / the resort
  operators (SEVABEL for Les Menuires/Saint-Martin, SETAM for Val Thorens) or a licensed Skiplan feed.

## How PNS behaves
- Planning routes ignore status and are labelled "Planning route · assumes normal operation".
- Live routes require every lift and piste used to have a current (≤ 15 min) official "open" status.
  With no feed every lift is "unknown", so PNS explains why no live route can be confirmed.
- `src/services/liftStatus.ts` already matches a future feed to the network by official name
  (normalised) and kind, and `netlify/functions/lift-status.ts` is where a permitted feed goes.
- Users can mark a lift or piste closed by hand (planned: Settings → manual closures); routes then
  avoid it, labelled as manual information.
