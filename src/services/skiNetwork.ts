/**
 * PNS ski network: loading, map matching and directed routing over the graph built by
 * scripts/build-ski-network.mjs from OpenStreetMap (ODbL) data.
 *
 * Two routing modes (AGENTS.md):
 * - planning: verified geographical connections, assuming normal operation. Opening status
 *   is NOT checked and the result must be labelled "Planning route".
 * - live: every lift and piste used must have a current (fresh) official "open" status.
 *   Unknown or stale status is never treated as open.
 * Pure functions, no DOM: shared by the website, tests and (later) a native app.
 */
export type Difficulty = 'green' | 'blue' | 'red' | 'black';
export type EdgeKind = 'piste' | 'connection' | 'lift' | 'link';
export type LngLat = [number, number];

export interface RawEdge {
  f: number; t: number; k: EdgeKind; n: string | null; ref?: string | null; d?: Difficulty | null;
  lt?: string; m: number; s?: number; ds?: 'osm' | 'estimate'; up: number; dn: number;
  oh?: string | null; occ?: string | null; osm?: string; why?: string; derived?: boolean; rev?: boolean; g: LngLat[];
}
export interface RawFacility {
  id: string; c: FacilityCategory; n: string | null; lat: number; lon: number; ele?: number | null;
  oh?: string | null; ph?: string | null; web?: string | null; pl?: string | null;
}
export interface RawNetwork {
  meta: Record<string, unknown> & { attribution: string; sourceTimestamp?: string | null; builtAt?: string };
  nodes: [number, number, number, number | null][];
  edges: RawEdge[];
  facilities: RawFacility[];
}
export type FacilityCategory =
  | 'restaurant' | 'toilet' | 'first-aid' | 'information' | 'ticket-office' | 'bus-stop' | 'hotel'
  | 'lift-station' | 'place' | 'peak' | 'pharmacy' | 'defibrillator' | 'ski-shop';

export interface NetNode { i: number; osm: number; lat: number; lon: number; ele: number | null }
export interface NetEdge {
  i: number; from: number; to: number; kind: EdgeKind; name: string | null; ref: string | null;
  difficulty: Difficulty | null; liftType: string | null; metres: number; rideSeconds: number | null;
  durationSource: 'osm' | 'estimate' | null; up: number; down: number; openingHours: string | null;
  osm: string | null; derivedWhy: string | null; geometry: LngLat[];
}
export interface Network {
  meta: RawNetwork['meta'];
  nodes: NetNode[];
  edges: NetEdge[];
  out: number[][];
  inc: number[][];
  facilities: RawFacility[];
  grid: Map<string, number[]>;
}

// ---------- geometry ----------
const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;
export function distance(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
export function bearing(a: LngLat, b: LngLat): number {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
/** signed smallest difference b - a in degrees, -180..180 (positive = clockwise / right) */
export function turnAngle(a: number, b: number): number {
  return ((b - a + 540) % 360) - 180;
}
export function lineLength(g: LngLat[]): number {
  let s = 0;
  for (let i = 1; i < g.length; i++) s += distance(g[i - 1], g[i]);
  return s;
}
/** Project point p onto polyline g. Returns distance from p, fraction along the line (by length), point and segment bearing. */
export function projectOnLine(g: LngLat[], p: LngLat) {
  const total = lineLength(g) || 1;
  const k = Math.cos(rad(p[1]));
  let best = { dist: Infinity, along: 0, point: g[0], bearing: 0 };
  let acc = 0;
  for (let i = 1; i < g.length; i++) {
    const a = g[i - 1], b = g[i];
    const ax = (a[0] - p[0]) * k, ay = a[1] - p[1], bx = (b[0] - p[0]) * k, by = b[1] - p[1];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const q: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const d = distance(p, q);
    const segLen = distance(a, b);
    if (d < best.dist) best = { dist: d, along: acc + segLen * t, point: q, bearing: bearing(a, b) };
    acc += segLen;
  }
  return { distance: best.dist, fraction: best.along / total, along: best.along, point: best.point, bearing: best.bearing };
}
/** Sub-line of g between fractions f0 < f1 (by length). */
export function sliceLine(g: LngLat[], f0: number, f1: number): LngLat[] {
  const total = lineLength(g);
  if (total === 0) return [g[0], g[g.length - 1]];
  const a = f0 * total, b = f1 * total;
  const out: LngLat[] = [];
  let acc = 0;
  for (let i = 1; i < g.length; i++) {
    const seg = distance(g[i - 1], g[i]);
    const s0 = acc, s1 = acc + seg;
    const at = (d: number): LngLat => {
      const t = seg ? (d - s0) / seg : 0;
      return [g[i - 1][0] + (g[i][0] - g[i - 1][0]) * t, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * t];
    };
    if (s1 >= a && s0 <= b) {
      if (!out.length) out.push(at(Math.max(a, s0)));
      out.push(at(Math.min(b, s1)));
    }
    acc = s1;
  }
  return out.length >= 2 ? out : [g[0], g[g.length - 1]];
}
/** Point and bearing at metres `d` along polyline g. */
export function pointAlong(g: LngLat[], d: number): { point: LngLat; bearing: number } {
  let acc = 0;
  for (let i = 1; i < g.length; i++) {
    const seg = distance(g[i - 1], g[i]);
    if (acc + seg >= d || i === g.length - 1) {
      const t = seg ? Math.max(0, Math.min(1, (d - acc) / seg)) : 0;
      return { point: [g[i - 1][0] + (g[i][0] - g[i - 1][0]) * t, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * t], bearing: bearing(g[i - 1], g[i]) };
    }
    acc += seg;
  }
  return { point: g[0], bearing: 0 };
}

// ---------- loading ----------
const CELL = 0.002;
const cellKey = (lon: number, lat: number) => `${Math.floor(lon / CELL)}:${Math.floor(lat / CELL)}`;

export function prepareNetwork(raw: RawNetwork): Network {
  const nodes: NetNode[] = raw.nodes.map(([osm, lat, lon, ele], i) => ({ i, osm, lat, lon, ele }));
  const edges: NetEdge[] = raw.edges.map((e, i) => ({
    i, from: e.f, to: e.t, kind: e.k, name: e.n ?? null, ref: e.ref ?? null, difficulty: e.d ?? null,
    liftType: e.lt ?? null, metres: e.m, rideSeconds: e.s ?? null, durationSource: e.ds ?? null,
    up: e.up ?? 0, down: e.dn ?? 0, openingHours: e.oh ?? null, osm: e.osm ?? null,
    derivedWhy: e.derived ? e.why ?? 'derived' : null, geometry: e.g,
  }));
  const out: number[][] = nodes.map(() => []);
  const inc: number[][] = nodes.map(() => []);
  const grid = new Map<string, number[]>();
  for (const e of edges) {
    out[e.from].push(e.i);
    inc[e.to].push(e.i);
    if (e.kind === 'link') continue;
    const keys = new Set<string>();
    for (const c of e.geometry) keys.add(cellKey(c[0], c[1]));
    for (const k of keys) {
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k)!.push(e.i);
    }
  }
  return { meta: raw.meta, nodes, edges, out, inc, facilities: raw.facilities, grid };
}

let cached: Promise<Network> | null = null;
/** Fetch /data/ski-network.json once (the service worker keeps it for offline use). */
export function loadNetwork(url = '/data/ski-network.json'): Promise<Network> {
  cached ??= fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`Ski network unavailable (HTTP ${r.status})`);
      return r.json() as Promise<RawNetwork>;
    })
    .then(prepareNetwork)
    .catch((e) => {
      cached = null;
      throw e;
    });
  return cached;
}

export const nodeLngLat = (net: Network, i: number): LngLat => [net.nodes[i].lon, net.nodes[i].lat];

// ---------- labels ----------
export const LIFT_LABEL: Record<string, string> = {
  cable_car: 'cable car', gondola: 'gondola', mixed_lift: 'mixed lift (chairs and cabins)', chair_lift: 'chairlift',
  drag_lift: 'drag lift', 't-bar': 'T-bar', 'j-bar': 'J-bar', platter: 'button lift', rope_tow: 'rope tow',
  magic_carpet: 'magic carpet', funicular: 'funicular',
};
export function edgeTitle(e: Pick<NetEdge, 'kind' | 'name' | 'difficulty' | 'liftType' | 'ref'>): string {
  const name = e.name ?? (e.ref ? `run ${e.ref}` : null);
  if (e.kind === 'lift') return `${name ?? 'Unnamed lift'} ${LIFT_LABEL[e.liftType ?? ''] ?? 'lift'}`;
  if (e.kind === 'piste') return `${name ?? 'Unnamed'} ${e.difficulty ?? ''} piste`.replace(/\s+/g, ' ');
  if (e.kind === 'connection') return name ? `${name} link path` : 'ski link path';
  return 'station walkway';
}

// ---------- status ----------
export type OpenState = 'open' | 'closed' | 'scheduled' | 'unknown';
export interface StatusEntry { state: OpenState; checkedAt: number; source: string; closesAt?: number | null }
/** Lookup of current status by edge, e.g. from an official feed matched to OSM ways/names. */
export type StatusLookup = (e: NetEdge) => StatusEntry | null;
export const STATUS_MAX_AGE_MS = 15 * 60_000;

// ---------- routing ----------
export interface Preferences { excludeBlack: boolean; excludeRed: boolean; pace?: number }
export const defaultPreferences: Preferences = { excludeBlack: true, excludeRed: false, pace: 1 };
export interface RouteOptions extends Preferences {
  mode: 'planning' | 'live';
  now?: number;
  status?: StatusLookup;
  /** extra edges to avoid, e.g. lifts the user marked closed */
  avoid?: Set<number>;
  maxSeconds?: number;
}

/** Average descent speeds (m/s) for a holiday skier, before the pace factor. Estimates, not measurements. */
export const SKI_SPEED: Record<Difficulty, number> = { green: 4, blue: 5, red: 5.5, black: 4.5 };
export const WALK_SPEED = 1.0;
export const LIFT_BOARDING_S = 120;

export function edgeSeconds(e: NetEdge, pace = 1): number {
  switch (e.kind) {
    case 'lift':
      return (e.rideSeconds ?? e.metres / 4) + LIFT_BOARDING_S;
    case 'piste':
      return e.metres / (SKI_SPEED[e.difficulty ?? 'red'] * pace) + e.up * 4;
    case 'connection':
      return e.metres / (2.5 * pace) + e.up * 6;
    default:
      return e.metres / WALK_SPEED + 10;
  }
}

export type Rejection = 'black' | 'red' | 'closed' | 'status-unknown' | 'status-stale' | 'closing' | 'avoided';
/** Why an edge cannot be used, or null if allowed. */
export function edgeRejection(e: NetEdge, o: RouteOptions, arrivalMs?: number): Rejection | null {
  if (o.avoid?.has(e.i)) return 'avoided';
  if (e.kind === 'piste') {
    if (!e.difficulty) return 'status-unknown';
    if (o.excludeBlack && e.difficulty === 'black') return 'black';
    if (o.excludeRed && e.difficulty === 'red') return 'red';
  }
  if (o.mode === 'live' && (e.kind === 'piste' || e.kind === 'lift')) {
    const s = o.status?.(e) ?? null;
    const now = o.now ?? Date.now();
    if (!s || s.state === 'unknown') return 'status-unknown';
    if (!Number.isFinite(s.checkedAt) || s.checkedAt > now + 60_000 || now - s.checkedAt > STATUS_MAX_AGE_MS) return 'status-stale';
    if (s.state !== 'open') return 'closed';
    if (s.closesAt != null && arrivalMs != null && arrivalMs >= s.closesAt) return 'closing';
  }
  return null;
}

/** A place where a route can start or end: a network node or a point part-way along an edge. */
export interface Anchor { node?: number; edge?: number; fraction?: number; accessMetres: number; point: LngLat }
export interface Leg { edge: NetEdge; from: number; to: number; geometry: LngLat[]; metres: number; seconds: number }
export interface Route {
  mode: 'planning' | 'live';
  legs: Leg[];
  startAccess: { metres: number; seconds: number; from: LngLat; to: LngLat } | null;
  endAccess: { metres: number; seconds: number; from: LngLat; to: LngLat } | null;
  seconds: number;
  metres: number;
  geometry: LngLat[];
  destination: { label: string; point: LngLat; facility?: RawFacility };
  usesDerivedLinks: number;
  difficulties: Difficulty[];
}

class Heap {
  private a: [number, number][] = [];
  get size() { return this.a.length; }
  push(k: number, v: number) {
    const a = this.a; a.push([k, v]);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop(): [number, number] {
    const a = this.a; const top = a[0]; const last = a.pop()!;
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) { const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; }
    }
    return top;
  }
}

export interface SearchResult { dist: Float64Array; prevEdge: Int32Array; startOf: Int32Array; starts: StartSeed[]; rejected: Map<Rejection, Set<number>> }
interface StartSeed { node: number; seconds: number; leg: Leg | null; access: Anchor }

function seedsFor(net: Network, a: Anchor, o: RouteOptions): StartSeed[] {
  const walk = a.accessMetres / WALK_SPEED;
  if (a.edge == null) return [{ node: a.node!, seconds: walk, leg: null, access: a }];
  const e = net.edges[a.edge];
  if (edgeRejection(e, o) != null) return [];
  const f = a.fraction ?? 0;
  const geometry = sliceLine(e.geometry, f, 1);
  const secs = edgeSeconds(e, o.pace) * (1 - f) - (e.kind === 'lift' && f > 0 ? LIFT_BOARDING_S * (1 - f) : 0);
  return [{ node: e.to, seconds: walk + secs, leg: { edge: e, from: -1, to: e.to, geometry, metres: e.metres * (1 - f), seconds: secs }, access: a }];
}

/** Dijkstra from one or more start anchors over allowed edges. */
export function search(net: Network, starts: Anchor[], o: RouteOptions): SearchResult {
  const n = net.nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prevEdge = new Int32Array(n).fill(-1);
  const startOf = new Int32Array(n).fill(-1);
  const seeds = starts.flatMap((a) => seedsFor(net, a, o));
  const heap = new Heap();
  seeds.forEach((s, k) => {
    if (s.seconds < dist[s.node]) { dist[s.node] = s.seconds; startOf[s.node] = k; prevEdge[s.node] = -1; heap.push(s.seconds, s.node); }
  });
  const rejected = new Map<Rejection, Set<number>>();
  const now = o.now ?? Date.now();
  const max = o.maxSeconds ?? 6 * 3600;
  while (heap.size) {
    const [d, u] = heap.pop();
    if (d > dist[u] || d > max) continue;
    for (const ei of net.out[u]) {
      const e = net.edges[ei];
      const why = edgeRejection(e, o, now + (d + edgeSeconds(e, o.pace)) * 1000);
      if (why) { if (!rejected.has(why)) rejected.set(why, new Set()); rejected.get(why)!.add(ei); continue; }
      const nd = d + edgeSeconds(e, o.pace);
      if (nd < dist[e.to]) { dist[e.to] = nd; prevEdge[e.to] = ei; startOf[e.to] = startOf[u]; heap.push(nd, e.to); }
    }
  }
  return { dist, prevEdge, startOf, starts: seeds, rejected };
}

/** Cost to reach an anchor (a destination) from a finished search, plus how. */
function arrival(net: Network, s: SearchResult, a: Anchor, o: RouteOptions): { seconds: number; node: number; partial: Leg | null } | null {
  const walk = a.accessMetres / WALK_SPEED;
  if (a.edge == null) {
    const d = s.dist[a.node!];
    return Number.isFinite(d) ? { seconds: d + walk, node: a.node!, partial: null } : null;
  }
  const e = net.edges[a.edge];
  if (edgeRejection(e, o) != null) return null;
  const d = s.dist[e.from];
  if (!Number.isFinite(d)) return null;
  const f = a.fraction ?? 1;
  const secs = edgeSeconds(e, o.pace) * f;
  return { seconds: d + secs + walk, node: e.from, partial: { edge: e, from: e.from, to: -1, geometry: sliceLine(e.geometry, 0, f), metres: e.metres * f, seconds: secs } };
}

function buildRoute(net: Network, s: SearchResult, endNode: number, partial: Leg | null, dest: Anchor, label: string, o: RouteOptions, facility?: RawFacility): Route {
  const legs: Leg[] = [];
  let u = endNode;
  while (s.prevEdge[u] !== -1) {
    const e = net.edges[s.prevEdge[u]];
    legs.unshift({ edge: e, from: e.from, to: e.to, geometry: e.geometry, metres: e.metres, seconds: edgeSeconds(e, o.pace) });
    u = e.from;
  }
  const seed = s.starts[s.startOf[endNode]];
  if (seed?.leg) legs.unshift(seed.leg);
  if (partial) legs.push(partial);
  const startPoint = seed?.access.point;
  const firstPoint = legs[0]?.geometry[0] ?? (seed ? nodeLngLat(net, seed.node) : dest.point);
  const lastPoint = legs.length ? legs[legs.length - 1].geometry[legs[legs.length - 1].geometry.length - 1] : firstPoint;
  const startAccess = seed && seed.access.accessMetres > 5 && startPoint ? { metres: seed.access.accessMetres, seconds: seed.access.accessMetres / WALK_SPEED, from: startPoint, to: firstPoint } : null;
  const endAccess = dest.accessMetres > 5 ? { metres: dest.accessMetres, seconds: dest.accessMetres / WALK_SPEED, from: lastPoint, to: dest.point } : null;
  const geometry: LngLat[] = [];
  if (startAccess) geometry.push(startAccess.from);
  for (const l of legs) geometry.push(...l.geometry);
  if (endAccess) geometry.push(endAccess.to);
  const seconds = legs.reduce((t, l) => t + l.seconds, 0) + (startAccess?.seconds ?? 0) + (endAccess?.seconds ?? 0);
  const metres = legs.reduce((t, l) => t + l.metres, 0) + (startAccess?.metres ?? 0) + (endAccess?.metres ?? 0);
  return {
    mode: o.mode, legs, startAccess, endAccess, seconds, metres, geometry,
    destination: { label, point: dest.point, facility },
    usesDerivedLinks: legs.filter((l) => l.edge.kind === 'link').length,
    difficulties: [...new Set(legs.map((l) => l.edge.difficulty).filter((d): d is Difficulty => !!d))],
  };
}

export interface Target { label: string; anchors: Anchor[]; facility?: RawFacility }
export interface RouteFailure { reason: string; detail: string[]; alternative?: { prefs: Partial<Preferences>; route: Route; label: string } }

/** Quickest route from start anchors to the best of several targets. */
export function routeToTargets(net: Network, starts: Anchor[], targets: Target[], o: RouteOptions): { routes: Route[] } | RouteFailure {
  if (!starts.length) return { reason: 'Your starting point is not on or near the mapped ski network.', detail: ['Choose a lift, piste or village closer to the pistes, or click the map near a piste.'] };
  const s = search(net, starts, o);
  const routes: Route[] = [];
  for (const t of targets) {
    let best: ReturnType<typeof arrival> & { a: Anchor } | null = null;
    for (const a of t.anchors) {
      const r = arrival(net, s, a, o);
      if (r && (!best || r.seconds < best.seconds)) best = { ...r, a };
    }
    if (best) routes.push(buildRoute(net, s, best.node, best.partial, best.a, t.label, o, t.facility));
  }
  routes.sort((a, b) => a.seconds - b.seconds);
  if (routes.length) return { routes };
  return explainFailure(net, starts, targets, o, s);
}

function explainFailure(net: Network, starts: Anchor[], targets: Target[], o: RouteOptions, s: SearchResult): RouteFailure {
  if (!targets.some((t) => t.anchors.length)) return { reason: 'The destination is not close enough to the mapped ski network to navigate to it.', detail: ['Its mapped position is more than the access distance from any piste, lift or link path.'] };
  const detail: string[] = [];
  const names = (why: Rejection) => {
    const set = s.rejected.get(why);
    if (!set) return '';
    const list = [...new Set([...set].map((i) => edgeTitle(net.edges[i])))].slice(0, 6);
    return list.join(', ');
  };
  if (o.mode === 'live') {
    const unk = s.rejected.get('status-unknown')?.size ?? 0;
    const stale = s.rejected.get('status-stale')?.size ?? 0;
    const closed = s.rejected.get('closed')?.size ?? 0;
    if (unk) detail.push(`${unk} lift or piste sections have no current official opening status, so they cannot be confirmed open (for example ${names('status-unknown')}).`);
    if (stale) detail.push(`${stale} sections have opening status older than ${STATUS_MAX_AGE_MS / 60000} minutes.`);
    if (closed) detail.push(`Closed: ${names('closed')}.`);
    return { reason: 'No confirmed live route: opening status could not be confirmed for the lifts and pistes needed.', detail: [...detail, 'Use a planning route to see the route under normal operation.'] };
  }
  // Try relaxing preferences, but only to explain and offer, never silently.
  const tries: { prefs: Partial<Preferences>; label: string }[] = [];
  if (o.excludeRed) tries.push({ prefs: { excludeRed: false }, label: 'Allow red runs' });
  if (o.excludeBlack) tries.push({ prefs: { excludeBlack: false, excludeRed: o.excludeRed }, label: 'Allow black runs' });
  if (o.excludeRed && o.excludeBlack) tries.push({ prefs: { excludeBlack: false, excludeRed: false }, label: 'Allow red and black runs' });
  for (const t of tries) {
    const alt = routeToTargets(net, starts, targets, { ...o, ...t.prefs });
    if ('routes' in alt && alt.routes.length) {
      const route = alt.routes[0];
      const needed = route.legs.filter((l) => (o.excludeRed && l.edge.difficulty === 'red') || (o.excludeBlack && l.edge.difficulty === 'black'));
      return {
        reason: `No route within your piste preferences (${o.excludeRed ? 'no red' : ''}${o.excludeRed && o.excludeBlack ? ', ' : ''}${o.excludeBlack ? 'no black' : ''}).`,
        detail: [`The quickest mapped route needs ${[...new Set(needed.map((l) => edgeTitle(l.edge)))].join(', ')}.`],
        alternative: { prefs: t.prefs, route, label: t.label },
      };
    }
  }
  return { reason: 'No connected route was found in the mapped ski network.', detail: ['There is no chain of mapped lifts, pistes and verified links between these points. This may be a gap in the OpenStreetMap data; it is reported rather than guessed.'] };
}

// ---------- anchoring and map matching ----------
export interface MatchCandidate { edge: NetEdge; distance: number; fraction: number; point: LngLat; bearing: number }
/** Edges whose geometry lies within `radius` metres of p, nearest first (one per edge). */
export function edgesNear(net: Network, p: LngLat, radius: number): MatchCandidate[] {
  const cells = Math.ceil(radius / 150) + 1;
  const [cx, cy] = [Math.floor(p[0] / CELL), Math.floor(p[1] / CELL)];
  const seen = new Set<number>();
  const out: MatchCandidate[] = [];
  for (let dx = -cells; dx <= cells; dx++)
    for (let dy = -cells; dy <= cells; dy++)
      for (const ei of net.grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
        if (seen.has(ei)) continue;
        seen.add(ei);
        const e = net.edges[ei];
        const pr = projectOnLine(e.geometry, p);
        if (pr.distance <= radius) out.push({ edge: e, distance: pr.distance, fraction: pr.fraction, point: pr.point, bearing: pr.bearing });
      }
  return out.sort((a, b) => a.distance - b.distance);
}

/**
 * Start anchors for a point that is not a GPS fix on the move (village, restaurant, map click):
 * nearby piste/link edges (part-way) and lift bottom stations. Never mid-lift.
 */
export function startAnchors(net: Network, p: LngLat, radius = 150): Anchor[] {
  const out: Anchor[] = [];
  for (const c of edgesNear(net, p, radius)) {
    if (c.edge.kind === 'lift') {
      const bottom = c.edge.geometry[0];
      const d = distance(p, bottom);
      if (d <= radius) out.push({ node: c.edge.from, accessMetres: d, point: p });
    } else out.push({ edge: c.edge.i, fraction: c.fraction, accessMetres: c.distance, point: p });
  }
  return out.slice(0, 24);
}
/** Destination anchors: where a skier can stop near p (piste part-way, lift top station, node). */
export function endAnchors(net: Network, p: LngLat, radius = 150): Anchor[] {
  const out: Anchor[] = [];
  for (const c of edgesNear(net, p, radius)) {
    if (c.edge.kind === 'lift') {
      const top = c.edge.geometry[c.edge.geometry.length - 1];
      const d = distance(p, top);
      if (d <= radius) out.push({ node: c.edge.to, accessMetres: d, point: p });
    } else out.push({ edge: c.edge.i, fraction: c.fraction, accessMetres: c.distance, point: p });
  }
  return out.slice(0, 24);
}

export interface Fix { lat: number; lon: number; accuracy: number; heading?: number | null; speed?: number | null; timestamp: number }
export type MatchResult =
  | { status: 'matched'; candidate: MatchCandidate; anchors: Anchor[] }
  | { status: 'ambiguous'; candidates: MatchCandidate[]; anchors: Anchor[] }
  | { status: 'off-network'; nearest: MatchCandidate | null }
  | { status: 'inaccurate'; accuracy: number };

/** Which piste, lift or junction a GPS fix is on. Ambiguous results must be confirmed by the user. */
export function matchFix(net: Network, fix: Fix, maxAccuracy = 50): MatchResult {
  if (!Number.isFinite(fix.accuracy) || fix.accuracy > maxAccuracy) return { status: 'inaccurate', accuracy: fix.accuracy };
  const p: LngLat = [fix.lon, fix.lat];
  const radius = Math.max(20, fix.accuracy * 1.5);
  let cands = edgesNear(net, p, radius);
  if (!cands.length) {
    const wide = edgesNear(net, p, 300);
    return { status: 'off-network', nearest: wide[0] ?? null };
  }
  const moving = fix.speed != null && fix.speed > 2 && fix.heading != null && Number.isFinite(fix.heading);
  if (moving) {
    const aligned = cands.filter((c) => Math.abs(turnAngle(c.bearing, fix.heading!)) < 60);
    if (aligned.length) cands = aligned;
  } else cands = cands.filter((c) => c.edge.kind !== 'lift' || c.fraction < 0.05 || c.fraction > 0.95);
  if (!cands.length) return { status: 'off-network', nearest: null };
  const anchors: Anchor[] = cands.map((c) => ({ edge: c.edge.i, fraction: c.fraction, accessMetres: 0, point: c.point }));
  const names = new Set(cands.map((c) => `${c.edge.kind}:${c.edge.name ?? c.edge.osm}`));
  const clear = cands.length === 1 || names.size === 1 || cands[1].distance - cands[0].distance > Math.max(15, fix.accuracy);
  return clear ? { status: 'matched', candidate: cands[0], anchors: [anchors[0]] } : { status: 'ambiguous', candidates: cands.slice(0, 6), anchors };
}

// ---------- facilities ----------
export function facilityAnchors(net: Network, f: { lat: number; lon: number }, category?: FacilityCategory): Anchor[] {
  const radius = category === 'hotel' || category === 'place' || category === 'bus-stop' || category === 'information' || category === 'first-aid' || category === 'toilet' || category === 'ticket-office' ? 250 : 120;
  return endAnchors(net, [f.lon, f.lat], radius);
}
export function nearestFacilities(net: Network, starts: Anchor[], category: FacilityCategory, o: RouteOptions, limit = 5): { routes: Route[] } | RouteFailure {
  const p = starts[0]?.point;
  const pool = net.facilities.filter((f) => f.c === category && (!p || distance(p, [f.lon, f.lat]) < 15000));
  const targets: Target[] = pool.map((f) => ({ label: f.n ?? `${({ toilet: 'Toilets', 'first-aid': 'First aid point', information: 'Information point', restaurant: 'Restaurant' } as Record<string, string>)[category] ?? category} (no name in map data)`, anchors: facilityAnchors(net, f, category), facility: f })).filter((t) => t.anchors.length);
  if (!targets.length) return { reason: `No mapped ${category.replace('-', ' ')} is close enough to the ski network near you.`, detail: [] };
  const res = routeToTargets(net, starts, targets, o);
  if ('routes' in res) return { routes: res.routes.slice(0, limit) };
  return res;
}

// ---------- via stops ----------
/** Join consecutive routes (A→B, B→C) into one A→C route. Intermediate access walks count in time and distance. */
export function joinRoutes(parts: Route[]): Route {
  if (parts.length === 1) return parts[0];
  const first = parts[0], last = parts[parts.length - 1];
  const legs = parts.flatMap((p) => p.legs);
  const geometry = parts.flatMap((p) => p.geometry);
  return {
    mode: first.mode, legs, startAccess: first.startAccess, endAccess: last.endAccess,
    seconds: parts.reduce((t, p) => t + p.seconds, 0), metres: parts.reduce((t, p) => t + p.metres, 0),
    geometry, destination: last.destination,
    usesDerivedLinks: legs.filter((l) => l.edge.kind === 'link').length,
    difficulties: [...new Set(parts.flatMap((p) => p.difficulties))],
  };
}

/** Route from start through each via point (in order) to the target. */
export function routeVia(net: Network, starts: Anchor[], via: { label: string; point: LngLat }[], target: Target, o: RouteOptions): { routes: Route[] } | RouteFailure {
  const parts: Route[] = [];
  let from = starts;
  for (const v of via) {
    const res = routeToTargets(net, from, [{ label: v.label, anchors: endAnchors(net, v.point, 150) }], o);
    if (!('routes' in res)) return { ...res, reason: `Cannot reach the stop "${v.label}": ${res.reason}` };
    parts.push(res.routes[0]);
    from = startAnchors(net, res.routes[0].destination.point, 150);
  }
  const res = routeToTargets(net, from, [target], o);
  if (!('routes' in res)) return via.length ? { ...res, reason: `From the last stop: ${res.reason}` } : res;
  return { routes: [joinRoutes([...parts, res.routes[0]])] };
}
