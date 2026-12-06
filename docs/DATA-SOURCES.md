# Navigation data sources and licences

| Data | Source | Licence / terms | How PNS uses it |
| --- | --- | --- | --- |
| Pistes, lifts, piste relations, facilities (restaurants, toilets, first aid, information, hotels, bus stops, lift stations, villages) | OpenStreetMap via the Geofabrik Rhône-Alpes extract (`scripts/import-ski-network.mjs`, run in GitHub Actions) | ODbL 1.0. Attribution "© OpenStreetMap contributors" shown on the map and Navigate page. The derived graph (`public/data/ski-network.json`) is a Derivative Database and stays under ODbL. | Routing graph, names, difficulties, lift types, facility search |
| Elevation | Copernicus DEM GLO-30, tile N45 E006 from the AWS Open Data registry (`scripts/sample-elevation.mjs`) | Copernicus DEM licence (free use with attribution): © DLR e.V. / Airbus, provided under COPERNICUS by the EU and ESA | Lift direction (bottom → top), piste drop, sanity check that pistes are drawn downhill |
| OpenSnowMap | Renders OSM piste data (same source) | Tiles CC-BY-SA, data ODbL | Not used directly; we draw our own vectors from the same OSM data |
| Base map tiles | tile.openstreetmap.org, OpenTopoMap | OSM tile usage policy (light use, attribution, no bulk prefetch); OpenTopoMap CC-BY-SA | Background of the live navigation map; tiles cached only as viewed |
| Official lift/piste status | les3vallees.com live pages | Conditions of use forbid extracting the database | Linked only; see `LIVE-STATUS.md` |
| Official piste map (panorama) | Les 3 Vallées PDF | Redistribution permission unknown | Loaded privately in the browser only |

## Connection rules (no invented connections)
Two features connect only when:
1. OSM maps a shared node (a mapped junction), or
2. a lift terminal is within 60 m of a piste (station link: you leave or join the lift there), or a
   lift top is within 60 m of another lift bottom, or
3. a piste **end** stops within 15 m of another run (merge), or a piste **start** begins within 15 m
   of another run (branch),

and in cases 2–3 the two points differ by less than 25 m in height. Lines that merely cross
are not connected. Derived links are labelled in the route ("station link derived from mapped
positions"). Pistes are directed as drawn (OSM convention: downhill) and excluded if the DEM shows
them climbing; lifts go bottom → top only. Freeride/backcountry itineraries and pistes without a
difficulty are excluded. See `docs/SKI-NETWORK-REPORT.md` for counts and every excluded named way.

## Travel-time assumptions (estimates, not measurements)
Descent speed green 4 m/s, blue 5, red 5.5, black 4.5 (× pace: relaxed 0.75, fast 1.25), plus
4 s per metre of climb on a piste; link paths 2.5 m/s; walking 1 m/s. Lifts: `aerialway:duration`
from OSM when mapped, otherwise length ÷ typical speed for the lift type, plus 2 minutes boarding.
No live queue data is used.

## Restaurants and hotel positions
`src/data/nav-locations.json` holds positions for the numbered restaurants and the hotel, each
matched to an OSM feature and cross-checked against the official access description. They carry
`status` and `note`; panorama marker positions are separate and remain provisional.
