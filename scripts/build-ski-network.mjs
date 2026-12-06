// Build the directed PNS routing graph from the raw OpenStreetMap extract.
//
//   node scripts/build-ski-network.mjs
//     reads  data/osm/three-valleys-osm.json.gz, data/osm/three-valleys-elevation.json.gz
//     writes public/data/ski-network.json   (loaded by the browser, cached offline)
//            docs/SKI-NETWORK-REPORT.md     (what was imported, excluded and why)
//
// Rules (AGENTS.md, "Never invent geographical data"):
// - Names, difficulties, lift types and geometry come from OSM tags only.
// - Two ways connect only where OSM maps a shared node, or where a lift terminal or a piste
//   END-POINT is mapped within a few metres of another piste/lift (station links and run
//   merges, labelled `derived`). Crossing lines without a shared node are NOT connected.
// - Pistes are directed as drawn (OSM convention: downhill). A piste whose DEM profile climbs
//   overall is excluded and reported, never silently reversed.
// - Lifts are directed bottom -> top (by DEM). Down-riding is not assumed.
// - Pistes without a difficulty, freeride/off-piste itineraries and abandoned or private
//   ways are excluded.
// © OpenStreetMap contributors (ODbL 1.0). Elevations: Copernicus DEM GLO-30.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const DIFFICULTY = { novice: 'green', easy: 'blue', intermediate: 'red', advanced: 'black', expert: 'black' };
export const LIFT_TYPES = new Set(['cable_car', 'gondola', 'mixed_lift', 'chair_lift', 'drag_lift', 't-bar', 'j-bar', 'platter', 'rope_tow', 'magic_carpet', 'funicular']);
// Assumed average lift speeds (m/s) when OSM has no aerialway:duration. Documented estimates.
const LIFT_SPEED = { cable_car: 10, funicular: 8, gondola: 5, mixed_lift: 5, chair_lift: 4, drag_lift: 3, 't-bar': 3, 'j-bar': 3, platter: 3, rope_tow: 2, magic_carpet: 0.7 };
// Typical boarding/queue allowance per lift, seconds. Not live data.
export const LIFT_BOARDING_S = 120;
// Station and merge link radii (metres) and maximum height difference for a derived link.
export const STATION_RADIUS_M = 60;
export const MERGE_RADIUS_M = 15;
export const LINK_MAX_DELEV_M = 25;

const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
export function haversine(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
const lengthOf = (coords) => coords.slice(1).reduce((s, c, i) => s + haversine(coords[i], c), 0);

function parseDuration(v) {
  // aerialway:duration: minutes ("7", "7.5"), "mm:ss", or ISO 8601 "PT7M30S"
  if (!v) return null;
  let m;
  if ((m = /^\s*(\d+(?:\.\d+)?)\s*$/.exec(v))) return Number(m[1]) * 60;
  if ((m = /^\s*(\d+):(\d{1,2})\s*$/.exec(v))) return Number(m[1]) * 60 + Number(m[2]);
  if ((m = /^PT(?:(\d+)M)?(?:(\d+)S)?$/i.exec(v.trim()))) return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
  return null;
}

/** Turn raw Overpass elements + DEM table into the graph. Pure: exported for tests. */
export function buildNetwork(elements, elevationTable, meta = {}) {
  const ele = (lon, lat) => elevationTable[`${lat.toFixed(5)},${lon.toFixed(5)}`] ?? null;
  const report = { excluded: [], counts: {}, warnings: [] };
  const exclude = (w, why) => report.excluded.push({ id: `way/${w.id}`, name: w.tags?.name ?? null, why });

  // Names inherited from piste route relations (many runs are mapped as relation + unnamed ways).
  const relName = new Map();
  const relDiff = new Map();
  for (const r of elements) {
    if (r.type !== 'relation' || r.tags?.['piste:type'] !== 'downhill') continue;
    const name = r.tags['piste:name'] ?? r.tags.name ?? null;
    for (const m of r.members ?? []) {
      if (m.type !== 'way') continue;
      if (name && !relName.has(m.ref)) relName.set(m.ref, name);
      if (r.tags['piste:difficulty'] && !relDiff.has(m.ref)) relDiff.set(m.ref, r.tags['piste:difficulty']);
    }
  }

  // 1. Usable ways.
  const ways = [];
  for (const w of elements) {
    if (w.type !== 'way' || !w.geometry || !w.nodes || w.nodes.length < 2) continue;
    const t = w.tags ?? {};
    const coords = w.geometry.map((p) => [p.lon, p.lat]);
    if (t.abandoned === 'yes' || t['disused:aerialway'] || t.access === 'private' || t.access === 'no') { exclude(w, 'abandoned/private'); continue; }
    if (t.aerialway) {
      if (!LIFT_TYPES.has(t.aerialway)) continue; // stations, pylons, goods, zip lines
      if (t['aerialway:access'] === 'no' || t.disused === 'yes' || t.construction) { exclude(w, 'not open to skiers'); continue; }
      let nodes = w.nodes, c = coords;
      const e0 = ele(...c[0]), e1 = ele(...c.at(-1));
      if (e0 == null || e1 == null) { exclude(w, 'no elevation'); continue; }
      if (e1 < e0) { nodes = [...nodes].reverse(); c = [...c].reverse(); }
      const metres = lengthOf(c);
      const dur = parseDuration(t['aerialway:duration']);
      const speed = LIFT_SPEED[t.aerialway] ?? 4;
      const detachSpeed = t.aerialway === 'chair_lift' ? (t['aerialway:detachable'] === 'yes' ? 5 : t['aerialway:detachable'] === 'no' ? 2.3 : speed) : speed;
      ways.push({
        kind: 'lift', id: w.id, nodes, coords: c, tags: t,
        name: t.name ?? t['aerialway:name'] ?? null, ref: t.ref ?? null,
        liftType: t.aerialway, metres, rise: Math.abs(e1 - e0),
        rideSeconds: dur ?? Math.round(metres / detachSpeed), durationSource: dur ? 'osm' : 'estimate',
        occupancy: t['aerialway:occupancy'] ?? null, capacity: t['aerialway:capacity'] ?? null,
        openingHours: t.opening_hours ?? null, reversed: e1 < e0,
      });
      continue;
    }
    const pt = t['piste:type'];
    if (pt !== 'downhill' && pt !== 'connection') continue;
    if (t['piste:grooming'] === 'backcountry' || t['piste:difficulty'] === 'freeride' || t['piste:difficulty'] === 'extreme') { exclude(w, 'freeride/backcountry, not a piste'); continue; }
    if (t.area === 'yes' || (w.nodes[0] === w.nodes.at(-1) && pt === 'downhill')) { exclude(w, 'piste area polygon (not a line)'); continue; }
    const name = t['piste:name'] ?? t.name ?? relName.get(w.id) ?? null;
    let difficulty = null;
    if (pt === 'downhill') {
      difficulty = DIFFICULTY[t['piste:difficulty'] ?? relDiff.get(w.id)] ?? null;
      if (!difficulty) { exclude(w, `unknown difficulty "${t['piste:difficulty'] ?? ''}"`); continue; }
    }
    const e0 = ele(...coords[0]), e1 = ele(...coords.at(-1));
    if (e0 == null || e1 == null) { exclude(w, 'no elevation'); continue; }
    const metres = lengthOf(coords);
    if (pt === 'downhill' && e1 - e0 > Math.max(15, 0.08 * metres)) { exclude(w, `drawn uphill: DEM climbs ${Math.round(e1 - e0)} m over ${Math.round(metres)} m`); continue; }
    ways.push({
      kind: pt === 'connection' ? 'connection' : 'piste', id: w.id, nodes: w.nodes, coords, tags: t, name,
      ref: t['piste:ref'] ?? t.ref ?? null, difficulty, metres,
      bothWays: pt === 'connection' && t.oneway === 'no',
      grooming: t['piste:grooming'] ?? null, lit: t['piste:lit'] ?? null,
    });
  }

  // 2. Graph nodes: way ends, nodes shared by ≥2 usable ways, and derived link vertices.
  const useCount = new Map();
  const coordOf = new Map();
  for (const w of ways) {
    const seen = new Set();
    w.nodes.forEach((n, i) => {
      coordOf.set(n, w.coords[i]);
      if (seen.has(n)) return;
      seen.add(n);
      useCount.set(n, (useCount.get(n) ?? 0) + 1);
    });
  }
  const isGraphNode = new Set();
  for (const w of ways) {
    isGraphNode.add(w.nodes[0]);
    isGraphNode.add(w.nodes.at(-1));
    if (w.kind !== 'lift') for (const n of w.nodes) if (useCount.get(n) > 1) isGraphNode.add(n);
  }
  // Lift interiors are never junctions: nobody joins a chairlift mid-span.
  // A piste that shares a node with a lift's interior is ignored for that node.

  // Spatial grid of piste vertices for derived links.
  const CELL = 0.001; // ~80-110 m
  const grid = new Map();
  const gkey = (lon, lat) => `${Math.floor(lon / CELL)}:${Math.floor(lat / CELL)}`;
  for (const w of ways) {
    if (w.kind === 'lift') continue;
    w.nodes.forEach((n, i) => {
      const k = gkey(...w.coords[i]);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push({ way: w, i, node: n });
    });
  }
  const near = (c, radius) => {
    const out = [];
    const [cx, cy] = [Math.floor(c[0] / CELL), Math.floor(c[1] / CELL)];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
      for (const v of grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
        const d = haversine(c, v.way.coords[v.i]);
        if (d <= radius) out.push({ ...v, d });
      }
    return out;
  };
  const elevOfNode = (n) => { const c = coordOf.get(n); return c ? ele(...c) : null; };

  const links = []; // {from, to, metres, why}
  const addLink = (from, to, why) => {
    if (from === to) return;
    const a = elevOfNode(from), b = elevOfNode(to);
    if (a == null || b == null || Math.abs(a - b) > LINK_MAX_DELEV_M) return;
    isGraphNode.add(from); isGraphNode.add(to);
    links.push({ from, to, metres: haversine(coordOf.get(from), coordOf.get(to)), why });
  };
  // nearest vertex per piste way, so one link per run rather than one per vertex
  const nearestPerWay = (c, radius) => {
    const best = new Map();
    for (const v of near(c, radius)) if (!best.has(v.way.id) || best.get(v.way.id).d > v.d) best.set(v.way.id, v);
    return [...best.values()];
  };
  const lifts = ways.filter((w) => w.kind === 'lift');
  for (const L of lifts) {
    const bottom = L.nodes[0], top = L.nodes.at(-1);
    for (const v of nearestPerWay(L.coords.at(-1), STATION_RADIUS_M)) if (v.i < v.way.nodes.length - 1 || v.way.bothWays) addLink(top, v.node, 'lift-top-station');
    for (const v of nearestPerWay(L.coords[0], STATION_RADIUS_M)) if (v.i > 0 || v.way.bothWays) addLink(v.node, bottom, 'lift-bottom-station');
    for (const M of lifts) if (M !== L && haversine(L.coords.at(-1), M.coords[0]) <= STATION_RADIUS_M) addLink(top, M.nodes[0], 'lift-to-lift-station');
  }
  // Run merges and branches: a piste END that stops within MERGE_RADIUS of another run's line
  // joins it; a piste START within MERGE_RADIUS branches off it. Interior crossings never link.
  for (const w of ways) {
    if (w.kind === 'lift') continue;
    const endN = w.nodes.at(-1), startN = w.nodes[0];
    if (useCount.get(endN) === 1) for (const v of nearestPerWay(w.coords.at(-1), MERGE_RADIUS_M)) if (v.way !== w && v.i > 0) addLink(endN, v.node, 'run-merge');
    if (useCount.get(startN) === 1) for (const v of nearestPerWay(w.coords[0], MERGE_RADIUS_M)) if (v.way !== w && v.i < v.way.nodes.length - 1) addLink(v.node, startN, 'run-branch');
  }

  // 3. Split ways at graph nodes into directed edges.
  const nodeIndex = new Map();
  const nodes = [];
  const idx = (n) => {
    if (!nodeIndex.has(n)) { const c = coordOf.get(n); nodeIndex.set(n, nodes.length); nodes.push([n, +c[1].toFixed(6), +c[0].toFixed(6), ele(...c)]); }
    return nodeIndex.get(n);
  };
  const edges = [];
  const r5 = (c) => [+c[0].toFixed(5), +c[1].toFixed(5)];
  for (const w of ways) {
    if (w.kind === 'lift') {
      edges.push({
        f: idx(w.nodes[0]), t: idx(w.nodes.at(-1)), k: 'lift', n: w.name, ref: w.ref, lt: w.liftType,
        m: Math.round(w.metres), s: w.rideSeconds, ds: w.durationSource, up: Math.round(w.rise), dn: 0,
        oh: w.openingHours, occ: w.occupancy, osm: `way/${w.id}`, g: w.coords.map(r5),
      });
      continue;
    }
    let start = 0;
    for (let i = 1; i < w.nodes.length; i++) {
      if (!isGraphNode.has(w.nodes[i]) && i < w.nodes.length - 1) continue;
      const seg = w.coords.slice(start, i + 1);
      const segNodes = w.nodes.slice(start, i + 1);
      let up = 0, dn = 0;
      for (let j = 1; j < seg.length; j++) {
        const a = ele(...seg[j - 1]), b = ele(...seg[j]);
        if (a == null || b == null) continue;
        if (b > a) up += b - a; else dn += a - b;
      }
      const base = { k: w.kind, n: w.name, ref: w.ref, d: w.difficulty, m: Math.round(lengthOf(seg)), up: Math.round(up), dn: Math.round(dn), osm: `way/${w.id}` };
      edges.push({ ...base, f: idx(segNodes[0]), t: idx(segNodes.at(-1)), g: seg.map(r5) });
      if (w.bothWays) edges.push({ ...base, f: idx(segNodes.at(-1)), t: idx(segNodes[0]), up: base.dn, dn: base.up, g: [...seg].reverse().map(r5), rev: true });
      start = i;
    }
  }
  for (const L of links) {
    edges.push({ f: idx(L.from), t: idx(L.to), k: 'link', n: null, m: Math.round(L.metres), up: 0, dn: 0, why: L.why, derived: true, g: [r5(coordOf.get(L.from)), r5(coordOf.get(L.to))] });
  }

  // 4. Facilities (POIs) with category; attached at runtime to nearby network nodes.
  const cat = (t) => {
    if (/^(restaurant|cafe|bar|fast_food|pub)$/.test(t.amenity ?? '') || t.tourism === 'alpine_hut') return 'restaurant';
    if (t.amenity === 'toilets') return 'toilet';
    if (/^(first_aid|clinic|doctors|hospital)$/.test(t.amenity ?? '') || /^(first_aid|ambulance_station|rescue_station|mountain_rescue)$/.test(t.emergency ?? '') || t.amenity === 'ambulance_station') return 'first-aid';
    if (t.emergency === 'defibrillator') return 'defibrillator';
    if (t.tourism === 'information' && (t.information === 'office' || t.information === 'visitor_centre' || !t.information)) return 'information';
    if (t.amenity === 'ticket' || t.shop === 'ticket') return 'ticket-office';
    if (t.amenity === 'pharmacy') return 'pharmacy';
    if (t.highway === 'bus_stop' || t.amenity === 'bus_station') return 'bus-stop';
    if (/^(hotel|chalet|apartment|guest_house|hostel)$/.test(t.tourism ?? '')) return 'hotel';
    if (t.aerialway === 'station') return 'lift-station';
    if (t.place) return 'place';
    if (t.natural === 'peak' || t.natural === 'saddle') return 'peak';
    if (t.amenity === 'ski_school' || t.amenity === 'ski_rental' || t.shop === 'ski') return 'ski-shop';
    return null;
  };
  const facilities = [];
  for (const e of elements) {
    if (e.type === 'relation') continue;
    const t = e.tags ?? {};
    if (t['piste:type'] || (t.aerialway && t.aerialway !== 'station')) continue;
    const c = cat(t);
    if (!c) continue;
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (c === 'information' && t.information && !/^(office|visitor_centre)$/.test(t.information)) continue;
    facilities.push({
      id: `${e.type}/${e.id}`, c, n: t.name ?? null, lat: +lat.toFixed(6), lon: +lon.toFixed(6),
      ele: t.ele ? Number.parseFloat(t.ele) || null : null,
      oh: t.opening_hours ?? null, ph: t.phone ?? t['contact:phone'] ?? null, web: t.website ?? t['contact:website'] ?? null,
      pl: t.place ?? null,
    });
  }

  report.counts = {
    nodes: nodes.length, edges: edges.length,
    pisteEdges: edges.filter((e) => e.k === 'piste').length,
    connectionEdges: edges.filter((e) => e.k === 'connection').length,
    lifts: edges.filter((e) => e.k === 'lift').length,
    derivedLinks: links.length,
    namedPisteWays: ways.filter((w) => w.kind === 'piste' && w.name).length,
    unnamedPisteWays: ways.filter((w) => w.kind === 'piste' && !w.name).length,
    facilities: facilities.length,
  };
  return {
    meta: {
      ...meta,
      builtAt: new Date().toISOString(),
      attribution: 'Ski network data © OpenStreetMap contributors (ODbL 1.0). Elevation: Copernicus DEM GLO-30 (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the EU and ESA).',
      rules: {
        stationRadiusM: STATION_RADIUS_M, mergeRadiusM: MERGE_RADIUS_M, linkMaxDeltaElevationM: LINK_MAX_DELEV_M,
        liftBoardingSeconds: LIFT_BOARDING_S,
        status: 'Opening status is not part of this dataset. Every edge is "unknown" until a current official status is applied.',
      },
    },
    nodes, edges, facilities, report,
  };
}

function writeReport(net) {
  const r = net.report;
  const byWhy = {};
  for (const x of r.excluded) byWhy[x.why.replace(/:.*/, '')] = (byWhy[x.why.replace(/:.*/, '')] ?? 0) + 1;
  const lines = [
    '# Ski network import report',
    '',
    `Generated by \`scripts/build-ski-network.mjs\` at ${net.meta.builtAt}. OSM data timestamp: ${net.meta.sourceTimestamp ?? 'unknown'}.`,
    '',
    net.meta.attribution,
    '',
    '## Counts',
    '',
    ...Object.entries(r.counts).map(([k, v]) => `- ${k}: ${v}`),
    '',
    '## Excluded ways by reason',
    '',
    ...Object.entries(byWhy).map(([k, v]) => `- ${k}: ${v}`),
    '',
    '## Excluded named ways (first 200)',
    '',
    '| OSM | Name | Reason |',
    '| --- | --- | --- |',
    ...r.excluded.filter((x) => x.name).slice(0, 200).map((x) => `| [${x.id}](https://www.openstreetmap.org/${x.id}) | ${x.name} | ${x.why} |`),
    '',
  ];
  mkdirSync('docs', { recursive: true });
  writeFileSync('docs/SKI-NETWORK-REPORT.md', lines.join('\n'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const osmPath = 'data/osm/three-valleys-osm.json.gz';
  if (!existsSync(osmPath)) throw new Error(`${osmPath} missing: run the "Import ski network" GitHub Action first`);
  const osm = JSON.parse(gunzipSync(readFileSync(osmPath)));
  const elev = JSON.parse(gunzipSync(readFileSync('data/osm/three-valleys-elevation.json.gz')));
  const net = buildNetwork(osm.elements, elev.elevation, { sourceTimestamp: osm.meta.sourceTimestamp, retrievedAt: osm.meta.retrievedAt, bbox: osm.meta.bbox, elevationSource: elev.meta.source });
  writeReport(net);
  const { report, ...pub } = net;
  mkdirSync('public/data', { recursive: true });
  writeFileSync('public/data/ski-network.json', JSON.stringify(pub));
  console.log(report.counts);
}
