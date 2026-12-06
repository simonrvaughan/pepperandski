// Fetch raw ski geometry for Les Trois Vallées from OpenStreetMap (Overpass API)
// and terrain elevations for every piste/lift vertex (Open-Meteo elevation API,
// Copernicus DEM GLO-90). Runs in GitHub Actions (.github/workflows/import-ski-network.yml)
// because the development sandbox cannot reach these hosts.
//
//   node scripts/import-ski-network.mjs            -> data/osm/three-valleys-osm.json.gz
//                                                      data/osm/three-valleys-elevation.json.gz
//
// Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
// Elevation: Open-Meteo (CC BY 4.0) using Copernicus DEM GLO-90 (© DLR e.V. 2010-2014 and
// © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA).
// This step only downloads. scripts/build-ski-network.mjs turns the raw data into the
// directed routing graph; it never invents names, directions or connections.
import { writeFile, mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

// south, west, north, east: Orelle/Val Thorens to Courchevel/La Tania/Brides-les-Bains
export const BBOX = '45.19,6.45,45.50,6.80';
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const b = `(${BBOX})`;
const query = `[out:json][timeout:600][maxsize:1073741824];
(
  way["piste:type"~"^(downhill|connection|sled|nordic|hike|skitour)$"]${b};
  way["aerialway"]${b};
)->.lines;
(
  node["aerialway"~"^(station|pylon)$"]["name"]${b};
  node["aerialway"="station"]${b};
  way["aerialway"="station"]${b};
  nwr["amenity"~"^(restaurant|cafe|bar|fast_food|pub|toilets|first_aid|clinic|doctors|hospital|pharmacy|ticket|bus_station|ski_school|ski_rental|police|ambulance_station)$"]${b};
  nwr["emergency"~"^(first_aid|ambulance_station|rescue_station|mountain_rescue|defibrillator|phone)$"]${b};
  nwr["tourism"~"^(information|hotel|chalet|apartment|alpine_hut|wilderness_hut|guest_house|hostel)$"]${b};
  nwr["shop"~"^(ticket|ski|sports)$"]${b};
  nwr["highway"="bus_stop"]${b};
  nwr["public_transport"="platform"]${b};
  nwr["place"~"^(village|hamlet|locality|town|neighbourhood|isolated_dwelling)$"]${b};
  nwr["landuse"="winter_sports"]${b};
  nwr["site"="piste"]${b};
  nwr["natural"~"^(peak|saddle)$"]["name"]${b};
)->.pois;
rel["piste:type"]${b}->.rels;
.lines out body geom;
.pois out body center;
.rels out body;`;

async function overpass() {
  let lastError;
  for (const url of ENDPOINTS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'User-Agent': 'PepperandSki ski-network importer (github.com/simonrvaughan/pepperandski)' },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(900_000),
        });
        if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
        const raw = await res.json();
        if (!Array.isArray(raw.elements) || raw.remark) throw new Error(`${url} incomplete: ${raw.remark ?? 'no elements'}`);
        return { url, raw };
      } catch (e) {
        lastError = e;
        console.warn(String(e));
        await new Promise((r) => setTimeout(r, 15_000 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function elevations(points) {
  // points: Map key "lat,lon" (5 dp). Open-Meteo accepts 100 coordinates per call.
  const keys = [...points.keys()];
  const out = {};
  for (let i = 0; i < keys.length; i += 100) {
    const chunk = keys.slice(i, i + 100);
    const lat = chunk.map((k) => k.split(',')[0]).join(',');
    const lon = chunk.map((k) => k.split(',')[1]).join(',');
    let ok = false;
    for (let attempt = 0; attempt < 6 && !ok; attempt++) {
      try {
        const res = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`, { signal: AbortSignal.timeout(60_000) });
        if (res.status === 429) throw new Error('rate limited');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const j = await res.json();
        if (!Array.isArray(j.elevation) || j.elevation.length !== chunk.length) throw new Error('bad elevation response');
        chunk.forEach((k, n) => { out[k] = Number.isFinite(j.elevation[n]) ? Math.round(j.elevation[n]) : null; });
        ok = true;
      } catch (e) {
        console.warn(`elevation chunk ${i}: ${e}`);
        await new Promise((r) => setTimeout(r, 20_000 * (attempt + 1)));
      }
    }
    if (!ok) throw new Error(`elevation chunk ${i} failed`);
    if ((i / 100) % 50 === 0) console.log(`elevation ${i}/${keys.length}`);
    await new Promise((r) => setTimeout(r, 250));
  }
  return out;
}

const key = (lat, lon) => `${lat.toFixed(5)},${lon.toFixed(5)}`;

const { url, raw } = await overpass();
const lines = raw.elements.filter((e) => e.type === 'way' && e.geometry && (e.tags?.['piste:type'] || e.tags?.aerialway));
console.log(`Overpass ${url}: ${raw.elements.length} elements, ${lines.length} piste/lift ways`);
if (lines.length < 300) throw new Error('Suspiciously few piste/lift ways; refusing to write partial data');

const points = new Map();
for (const w of lines) for (const p of w.geometry) if (p) points.set(key(p.lat, p.lon), true);
console.log(`Fetching elevation for ${points.size} vertices`);
const elev = await elevations(points);

await mkdir('data/osm', { recursive: true });
const meta = {
  bbox: BBOX,
  retrievedAt: new Date().toISOString(),
  sourceTimestamp: raw.osm3s?.timestamp_osm_base ?? null,
  overpass: url,
  attribution: '© OpenStreetMap contributors, ODbL 1.0',
  licence: 'https://opendatacommons.org/licenses/odbl/1-0/',
};
await writeFile('data/osm/three-valleys-osm.json.gz', gzipSync(JSON.stringify({ meta, elements: raw.elements })));
await writeFile(
  'data/osm/three-valleys-elevation.json.gz',
  gzipSync(JSON.stringify({ meta: { retrievedAt: meta.retrievedAt, source: 'Open-Meteo elevation API (Copernicus DEM GLO-90, 90 m)', licence: 'CC BY 4.0', precision: 'lat,lon rounded to 5 dp' }, elevation: elev })),
);
console.log('Wrote data/osm/*.json.gz');
