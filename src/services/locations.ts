/**
 * Searchable starting points and destinations built from the imported network:
 * villages and places, lift bottom/top stations, piste starts, named junctions,
 * restaurants (all mapped ones plus our numbered eleven), hotels and other facilities.
 */
import { edgeTitle, type FacilityCategory, type Network, type RawFacility } from './skiNetwork';

export interface LocationOption {
  id: string;
  label: string;
  detail: string;
  kind: 'place' | 'lift-bottom' | 'lift-top' | 'piste' | 'junction' | 'restaurant' | 'favourite' | 'hotel' | 'facility' | 'coordinates' | 'map';
  lat: number;
  lon: number;
  category?: FacilityCategory;
  facility?: RawFacility;
  /** numbered restaurant id from restaurants.json */
  restaurantId?: string;
}

export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

const CAT_LABEL: Partial<Record<FacilityCategory, string>> = {
  restaurant: 'Restaurant', toilet: 'Toilets', 'first-aid': 'First aid', information: 'Information', 'ticket-office': 'Lift tickets',
  'bus-stop': 'Ski bus stop', hotel: 'Hotel', 'lift-station': 'Lift station', place: 'Village / area', peak: 'Summit', pharmacy: 'Pharmacy', defibrillator: 'Defibrillator', 'ski-shop': 'Ski shop',
};
export const categoryLabel = (c: FacilityCategory) => CAT_LABEL[c] ?? c;

export function buildLocationIndex(net: Network, extra: LocationOption[] = []): LocationOption[] {
  const out: LocationOption[] = [...extra];
  for (const f of net.facilities) {
    if (!f.n) continue;
    out.push({
      id: `f:${f.id}`, label: f.n, detail: `${categoryLabel(f.c)}${f.pl ? ` (${f.pl})` : ''}`,
      kind: f.c === 'place' ? 'place' : f.c === 'restaurant' ? 'restaurant' : f.c === 'hotel' ? 'hotel' : 'facility',
      lat: f.lat, lon: f.lon, category: f.c, facility: f,
    });
  }
  const seenLift = new Set<string>();
  const seenPiste = new Set<string>();
  for (const e of net.edges) {
    if (!e.name) continue;
    if (e.kind === 'lift' && !seenLift.has(e.osm ?? e.name)) {
      seenLift.add(e.osm ?? e.name);
      const b = net.nodes[e.from], t = net.nodes[e.to];
      out.push({ id: `lb:${e.osm}`, label: `${e.name} (bottom)`, detail: `${edgeTitle(e)}, bottom station${b.ele ? ` ${b.ele} m` : ''}`, kind: 'lift-bottom', lat: b.lat, lon: b.lon });
      out.push({ id: `lt:${e.osm}`, label: `${e.name} (top)`, detail: `${edgeTitle(e)}, top station${t.ele ? ` ${t.ele} m` : ''}`, kind: 'lift-top', lat: t.lat, lon: t.lon });
    } else if (e.kind === 'piste' && !seenPiste.has(`${e.name}|${e.difficulty}`)) {
      seenPiste.add(`${e.name}|${e.difficulty}`);
      // start of the first section of this named piste
      const firsts = net.edges.filter((x) => x.kind === 'piste' && x.name === e.name && x.difficulty === e.difficulty);
      const startEdge = firsts.find((x) => !net.inc[x.from].some((i) => net.edges[i].name === e.name)) ?? e;
      const n = net.nodes[startEdge.from];
      out.push({ id: `p:${e.name}|${e.difficulty}`, label: e.name, detail: `${edgeTitle(e)}, top of the run`, kind: 'piste', lat: n.lat, lon: n.lon });
    }
  }
  // junctions: nodes where two or more differently named runs meet
  for (const n of net.nodes) {
    const named = new Set<string>();
    for (const i of [...net.out[n.i], ...net.inc[n.i]]) {
      const e = net.edges[i];
      if (e.kind === 'piste' && e.name) named.add(e.name);
    }
    if (named.size >= 2 && net.out[n.i].length >= 2) {
      const list = [...named].sort();
      out.push({ id: `j:${n.i}`, label: `Junction ${list.slice(0, 3).join(' / ')}`, detail: `Piste junction${n.ele ? `, ${n.ele} m` : ''}`, kind: 'junction', lat: n.lat, lon: n.lon });
    }
  }
  return out;
}

const KIND_RANK: Record<LocationOption['kind'], number> = { favourite: 0, place: 1, hotel: 2, 'lift-bottom': 3, 'lift-top': 4, restaurant: 5, piste: 6, junction: 7, facility: 8, coordinates: 9, map: 10 };

export function searchLocations(index: LocationOption[], q: string, limit = 25): LocationOption[] {
  const coords = parseCoordinates(q);
  if (coords) return [{ id: `c:${coords.lat},${coords.lon}`, label: `${coords.lat.toFixed(5)}, ${coords.lon.toFixed(5)}`, detail: 'GPS coordinates', kind: 'coordinates', ...coords }];
  const terms = fold(q).split(' ').filter(Boolean);
  if (!terms.length) return index.filter((o) => o.kind === 'favourite').slice(0, limit);
  const scored: { o: LocationOption; s: number }[] = [];
  for (const o of index) {
    const hay = fold(`${o.label} ${o.detail}`);
    if (!terms.every((t) => hay.includes(t))) continue;
    const label = fold(o.label);
    const s = (label.startsWith(terms.join(' ')) ? 0 : label.includes(terms.join(' ')) ? 1 : 2) * 20 + KIND_RANK[o.kind];
    scored.push({ o, s });
  }
  return scored.sort((a, b) => a.s - b.s || a.o.label.localeCompare(b.o.label)).slice(0, limit).map((x) => x.o);
}

/** "45.3012, 6.5401" or "45.3012 6.5401" or "N45.3012 E6.5401" */
export function parseCoordinates(q: string): { lat: number; lon: number } | null {
  const m = /^\s*[nN]?\s*(-?\d{1,2}\.\d+)\s*[,;\s]\s*[eE]?\s*(-?\d{1,3}\.\d+)\s*$/.exec(q);
  if (!m) return null;
  const lat = Number(m[1]), lon = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}
