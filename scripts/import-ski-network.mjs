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
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

// south, west, north, east: Orelle/Val Thorens to Courchevel/La Tania/Brides-les-Bains
export const BBOX = '45.19,6.45,45.50,6.80';
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
// Split into small requests: one big query times out on the public Overpass servers.
const [S, W, N, E] = BBOX.split(',').map(Number);
const TILES = [];
for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
  const s = S + ((N - S) * i) / 3, n = S + ((N - S) * (i + 1)) / 3;
  const w = W + ((E - W) * j) / 3, e = W + ((E - W) * (j + 1)) / 3;
  TILES.push(`(${s.toFixed(4)},${w.toFixed(4)},${n.toFixed(4)},${e.toFixed(4)})`);
}
const linesQuery = (b) => `[out:json][timeout:180];
(
  way["piste:type"~"^(downhill|connection)$"]${b};
  way["aerialway"]${b};
);
out body geom;`;
const poiQuery = (b) => `[out:json][timeout:180];
(
  node["aerialway"="station"]${b};
  way["aerialway"="station"]${b};
  nwr["amenity"~"^(restaurant|cafe|bar|fast_food|pub|toilets|first_aid|clinic|doctors|hospital|pharmacy|ticket|bus_station|ski_school|ski_rental|ambulance_station)$"]${b};
  nwr["emergency"~"^(first_aid|ambulance_station|rescue_station|mountain_rescue|defibrillator)$"]${b};
  nwr["tourism"~"^(information|hotel|chalet|apartment|alpine_hut|guest_house|hostel)$"]${b};
  nwr["shop"~"^(ticket|ski)$"]${b};
  node["highway"="bus_stop"]${b};
  nwr["place"~"^(village|hamlet|locality|town|neighbourhood|isolated_dwelling)$"]${b};
  node["natural"~"^(peak|saddle)$"]["name"]${b};
);
out body center;`;
const relQuery = (b) => `[out:json][timeout:180];
rel["piste:type"="downhill"]${b};
out body;`;

async function overpass(query, label) {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const url of ENDPOINTS) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'User-Agent': 'PepperandSki ski-network importer (github.com/simonrvaughan/pepperandski)', Accept: 'application/json' },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(300_000),
        });
        const text = await res.text();
        if (!res.ok) throw new Error(`${url} HTTP ${res.status}: ${text.slice(0, 200)}`);
        let raw;
        try { raw = JSON.parse(text); } catch { throw new Error(`${url} non-JSON: ${text.replace(/\s+/g, ' ').slice(0, 300)}`); }
        if (!Array.isArray(raw.elements) || raw.remark) throw new Error(`${url} incomplete: ${raw.remark ?? 'no elements'}`);
        console.log(`${label}: ${raw.elements.length} elements from ${url}`);
        return { url, raw };
      } catch (e) {
        lastError = e;
        console.warn(`${label}: ${e}`);
        await new Promise((r) => setTimeout(r, 10_000 * (attempt + 1)));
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

// Parse an OPL file (osmium cat -f opl) into Overpass-style elements with geometry.
function parseOpl(text) {
  const unesc = (v) => v.replace(/%([0-9a-fA-F]+)%/g, (_m, h) => String.fromCodePoint(parseInt(h, 16)));
  const nodes = new Map(), ways = [], rels = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    const fields = line.split(' ');
    const type = fields[0][0], id = Number(fields[0].slice(1));
    const f = {};
    for (const x of fields.slice(1)) f[x[0]] = x.slice(1);
    const tags = {};
    if (f.T) for (const kv of f.T.split(',')) { if (!kv) continue; const i = kv.indexOf('='); tags[unesc(kv.slice(0, i))] = unesc(kv.slice(i + 1)); }
    if (type === 'n') nodes.set(id, { type: 'node', id, lat: Number(f.y), lon: Number(f.x), tags });
    else if (type === 'w') ways.push({ type: 'way', id, nodes: f.N ? f.N.split(',').map((n) => Number(n.slice(1))) : [], tags });
    else if (type === 'r') rels.push({ type: 'relation', id, tags, members: f.M ? f.M.split(',').filter(Boolean).map((m) => { const at = m.indexOf('@'); return { type: { n: 'node', w: 'way', r: 'relation' }[m[0]], ref: Number(m.slice(1, at)), role: unesc(m.slice(at + 1)) }; }) : [] });
  }
  const out = [];
  for (const n of nodes.values()) if (Object.keys(n.tags).length) out.push(n);
  for (const w of ways) {
    const geometry = w.nodes.map((n) => nodes.get(n)).filter(Boolean).map((n) => ({ lat: n.lat, lon: n.lon }));
    if (geometry.length !== w.nodes.length || !geometry.length) continue;
    const center = { lat: geometry.reduce((s, p) => s + p.lat, 0) / geometry.length, lon: geometry.reduce((s, p) => s + p.lon, 0) / geometry.length };
    out.push({ ...w, geometry, center });
  }
  out.push(...rels);
  return out;
}

let raw;
const oplArg = process.argv.indexOf('--opl');
if (oplArg > 0) {
  const text = await readFile(process.argv[oplArg + 1], 'utf8');
  const stampArg = process.argv.indexOf('--timestamp');
  raw = { elements: parseOpl(text), osm3s: { timestamp_osm_base: stampArg > 0 ? process.argv[stampArg + 1] : null }, source: 'Geofabrik extract' };
} else {
  const seen = new Map();
  let stamp = null;
  const jobs = [...TILES.map((t, i) => [linesQuery(t), `lines ${i + 1}/9`]), ...TILES.map((t, i) => [poiQuery(t), `pois ${i + 1}/9`]), [relQuery(`(${BBOX})`), 'relations']];
  for (const [q, label] of jobs) {
    const r = await overpass(q, label);
    stamp = r.raw.osm3s?.timestamp_osm_base ?? stamp;
    for (const el of r.raw.elements) {
      const k = `${el.type}/${el.id}`;
      const prev = seen.get(k);
      if (!prev || (el.geometry && !prev.geometry)) seen.set(k, el);
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  raw = { elements: [...seen.values()], osm3s: { timestamp_osm_base: stamp }, source: 'Overpass API' };
}
const lines = raw.elements.filter((e) => e.type === 'way' && e.geometry && (e.tags?.['piste:type'] || e.tags?.aerialway));
console.log(`Overpass: ${raw.elements.length} elements, ${lines.length} piste/lift ways`);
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
  via: raw.source,
  attribution: '© OpenStreetMap contributors, ODbL 1.0',
  licence: 'https://opendatacommons.org/licenses/odbl/1-0/',
};
await writeFile('data/osm/three-valleys-osm.json.gz', gzipSync(JSON.stringify({ meta, elements: raw.elements })));
await writeFile(
  'data/osm/three-valleys-elevation.json.gz',
  gzipSync(JSON.stringify({ meta: { retrievedAt: meta.retrievedAt, source: 'Open-Meteo elevation API (Copernicus DEM GLO-90, 90 m)', licence: 'CC BY 4.0', precision: 'lat,lon rounded to 5 dp' }, elevation: elev })),
);
console.log('Wrote data/osm/*.json.gz');
