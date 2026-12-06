/**
 * Route instructions, navigation progression, voice phrasing and simulation.
 * Pure functions over a Route from skiNetwork.ts so they can be unit tested and reused.
 * Turn directions are derived from the mapped OSM geometry of the legs on either side
 * of a manoeuvre; they are indicative and never invented when geometry is missing.
 */
import {
  bearing, distance, edgeTitle, LIFT_LABEL, lineLength, pointAlong, projectOnLine, turnAngle,
  type Difficulty, type LngLat, type Leg, type Network, type Route,
} from './skiNetwork';

export type Turn = 'straight' | 'keep-left' | 'keep-right' | 'left' | 'right' | 'sharp-left' | 'sharp-right' | 'back';
export interface Step {
  kind: 'start' | 'access' | 'lift' | 'piste' | 'connection' | 'link' | 'arrive' | 'ski';
  name: string | null;
  title: string;
  difficulty: Difficulty | null;
  liftType: string | null;
  /** metres along the whole route where this step starts */
  at: number;
  metres: number;
  seconds: number;
  rise: number;
  drop: number;
  turn: Turn | null;
  junctionWith: string[];
  text: string;
  next: string;
  osm: string[];
  derived: boolean;
  /** compact steps: stable key for editing, edges covered, the lift or place skied towards, named runs used */
  key?: string;
  edges?: number[];
  toward?: string | null;
  towardType?: string | null;
  via?: { name: string; difficulty: Difficulty | null; metres: number }[];
  /** wording edited by the user: spoken as written */
  custom?: boolean;
}

export function classifyTurn(angle: number): Turn {
  const a = Math.abs(angle);
  if (a < 25) return 'straight';
  if (a < 60) return angle < 0 ? 'keep-left' : 'keep-right';
  if (a < 135) return angle < 0 ? 'left' : 'right';
  if (a < 165) return angle < 0 ? 'sharp-left' : 'sharp-right';
  return 'back';
}
const TURN_TEXT: Record<Turn, string> = {
  straight: 'continue straight', 'keep-left': 'keep left', 'keep-right': 'keep right', left: 'turn left',
  right: 'turn right', 'sharp-left': 'turn sharp left', 'sharp-right': 'turn sharp right', back: 'turn back',
};
export const turnText = (t: Turn) => TURN_TEXT[t];

/** Bearing at the end / start of a line, measured over ~40 m to smooth GPS-drawn kinks. */
function endBearing(g: LngLat[]): number | null {
  if (g.length < 2) return null;
  const end = g[g.length - 1];
  let i = g.length - 2;
  while (i > 0 && distance(g[i], end) < 40) i--;
  return distance(g[i], end) > 3 ? bearing(g[i], end) : null;
}
function startBearing(g: LngLat[]): number | null {
  if (g.length < 2) return null;
  let i = 1;
  while (i < g.length - 1 && distance(g[0], g[i]) < 40) i++;
  return distance(g[0], g[i]) > 3 ? bearing(g[0], g[i]) : null;
}

export const fmtDistance = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`);
export const fmtDuration = (s: number) => {
  const m = Math.max(1, Math.round(s / 60));
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
};

/** Group consecutive legs on the same named lift/piste into steps and describe each manoeuvre. */
export function buildSteps(net: Network | null, route: Route, startLabel: string): Step[] {
  const steps: Step[] = [];
  let at = 0;
  steps.push(blank('start', startLabel, at, `Start at ${startLabel}.`));
  if (route.startAccess) {
    steps.push({ ...blank('access', null, at, `Walk or skate about ${fmtDistance(route.startAccess.metres)} to the ski network (straight-line estimate, not a mapped path).`), metres: route.startAccess.metres, seconds: route.startAccess.seconds, derived: false });
    at += route.startAccess.metres;
  }
  const groups: Leg[][] = [];
  for (const l of route.legs) {
    const last = groups[groups.length - 1]?.[0];
    const same = last && last.edge.kind === l.edge.kind && last.edge.kind !== 'lift' && last.edge.name === l.edge.name && last.edge.difficulty === l.edge.difficulty;
    if (same) groups[groups.length - 1].push(l);
    else groups.push([l]);
  }
  let prevGeom: LngLat[] | null = null;
  let prevKind: string | null = null;
  for (const g of groups) {
    const e = g[0].edge;
    const geom = g.flatMap((l) => l.geometry);
    const metres = g.reduce((s, l) => s + l.metres, 0);
    const seconds = g.reduce((s, l) => s + l.seconds, 0);
    const b0 = prevGeom ? endBearing(prevGeom) : null;
    const b1 = startBearing(geom);
    const turn = b0 != null && b1 != null ? classifyTurn(turnAngle(b0, b1)) : null;
    const junctionWith = net ? junctionNames(net, g[0].from, e.i) : [];
    const title = edgeTitle(e);
    const lead = turn && turn !== 'straight' ? `${cap(turnText(turn))}${prevKind === 'lift' ? ' when leaving the lift' : ''} onto ` : prevKind === 'lift' ? 'When leaving the lift, join ' : '';
    let text: string;
    const kind = e.kind as Step['kind'];
    if (e.kind === 'lift') {
      const ride = e.rideSeconds ? `ride about ${fmtDuration(e.rideSeconds)}` : 'ride time unknown';
      text = `${lead ? `${lead.replace(/ onto $/, ' towards')} ` : 'Proceed to '}${title}. Take it up ${Math.round(e.up)} m (${ride}${e.durationSource === 'estimate' ? ', estimated' : ''}).`.replace('towards ', 'towards the ').replace(/^Proceed to /, 'Proceed to the ');
    } else if (e.kind === 'link') {
      text = `Walk or skate ${fmtDistance(metres)} between the lift station and the next run (station link derived from mapped positions).`;
    } else {
      text = `${lead ? lead : 'Follow '}${lead ? 'the ' : 'the '}${title} for ${fmtDistance(metres)}${junctionWith.length ? ` (junction with ${junctionWith.slice(0, 2).join(', ')})` : ''}.`;
      text = text.replace(/^(.+?) onto the /, '$1 onto the ');
    }
    steps.push({
      kind, name: e.name, title, difficulty: e.difficulty, liftType: e.liftType, at, metres, seconds,
      rise: g.reduce((s, l) => s + (l.edge.kind === 'lift' ? l.edge.up : l.edge.up * (l.metres / Math.max(1, l.edge.metres))), 0),
      drop: g.reduce((s, l) => s + l.edge.down * (l.metres / Math.max(1, l.edge.metres)), 0),
      turn, junctionWith, text, next: '', osm: [...new Set(g.map((l) => l.edge.osm).filter((x): x is string => !!x))],
      derived: g.some((l) => l.edge.kind === 'link'),
    });
    at += metres;
    prevGeom = geom;
    prevKind = e.kind;
  }
  if (route.endAccess) {
    steps.push({ ...blank('access', null, at, `Leave the piste and walk about ${fmtDistance(route.endAccess.metres)} to ${route.destination.label} (straight-line estimate).`), metres: route.endAccess.metres, seconds: route.endAccess.seconds, derived: false });
    at += route.endAccess.metres;
  }
  steps.push(blank('arrive', route.destination.label, at, `You have arrived at ${route.destination.label}.`));
  // merge links into the following step's text and fill "next action"
  const visible = steps.filter((s, i) => !(s.kind === 'link' && s.metres < 25 && steps[i + 1]));
  for (let i = 0; i < visible.length - 1; i++) visible[i].next = visible[i + 1].text;
  return visible;
}
function blank(kind: Step['kind'], name: string | null, at: number, text: string): Step {
  return { kind, name, title: name ?? '', difficulty: null, liftType: null, at, metres: 0, seconds: 0, rise: 0, drop: 0, turn: null, junctionWith: [], text, next: '', osm: [], derived: false };
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Names of other mapped runs/lifts meeting at a node, excluding the one taken. */
function junctionNames(net: Network, node: number, taken: number): string[] {
  if (node < 0) return [];
  const names = new Set<string>();
  for (const ei of [...net.out[node], ...net.inc[node]]) {
    const e = net.edges[ei];
    if (ei === taken || e.kind === 'link' || e.kind === 'lift' || !e.name || e.name === net.edges[taken].name) continue;
    names.add(edgeTitle(e));
  }
  return [...names];
}

// ---------- compact (lift-to-lift) instructions ----------
const DIFF_ORDER: Difficulty[] = ['green', 'blue', 'red', 'black'];
const hardest = (ds: (Difficulty | null)[]) => ds.reduce<Difficulty | null>((h, d) => (d && (!h || DIFF_ORDER.indexOf(d) > DIFF_ORDER.indexOf(h)) ? d : h), null);
const liftName = (e: { name: string | null; liftType: string | null }) => `${e.name ?? 'unnamed'} ${LIFT_LABEL[e.liftType ?? ''] ?? 'lift'}`;

/**
 * One instruction per lift and one per ski stretch between lifts, e.g.
 * "From Belambra, ski to the Menuires chairlift" · "Take the Menuires chairlift up" ·
 * "Leave the lift, turn left and ski to the Mont de la Chambre chairlift via Violette (green)".
 * Short unnamed sections and station walkways are folded into the stretch they belong to.
 */
export function buildCompactSteps(route: Route, startLabel: string, custom: Record<string, string> = {}): Step[] {
  type Seg = { lift: Leg | null; legs: Leg[] };
  const segs: Seg[] = [];
  for (const l of route.legs) {
    if (l.edge.kind === 'lift') segs.push({ lift: l, legs: [l] });
    else if (segs.length && !segs[segs.length - 1].lift) segs[segs.length - 1].legs.push(l);
    else segs.push({ lift: null, legs: [l] });
  }
  const steps: Step[] = [];
  let at = 0;
  const startMetres = route.startAccess?.metres ?? 0;
  const startSecs = route.startAccess?.seconds ?? 0;
  steps.push(blank('start', startLabel, 0, `Start at ${startLabel}.`));
  let prevLift: Leg | null = null;
  segs.forEach((seg, i) => {
    const first = i === 0 && !seg.lift, last = i === segs.length - 1 && !seg.lift;
    const metres = seg.legs.reduce((t, l) => t + l.metres, 0) + (first ? startMetres : 0) + (last ? route.endAccess?.metres ?? 0 : 0);
    const seconds = seg.legs.reduce((t, l) => t + l.seconds, 0) + (first ? startSecs : 0) + (last ? route.endAccess?.seconds ?? 0 : 0);
    const edges = seg.legs.map((l) => l.edge.i);
    const osm = [...new Set(seg.legs.map((l) => l.edge.osm).filter((x): x is string => !!x))];
    if (seg.lift) {
      const e = seg.lift.edge;
      if (i === 0 && route.startAccess) {
        // walk straight to the first lift
        steps.push({ ...blank('ski', null, 0, `From ${startLabel}, walk about ${fmtDistance(startMetres)} to the ${liftName(e)}.`), metres: startMetres, seconds: startSecs, key: `walk:${e.osm}`, edges: [], toward: e.name, towardType: e.liftType, via: [] });
        at += startMetres;
      }
      const key = `lift:${e.osm ?? e.i}`;
      const text = `Take the ${liftName(e)} up ${Math.round(e.up)} m (${e.rideSeconds ? `about ${fmtDuration(e.rideSeconds)}` : 'ride time unknown'}${e.durationSource === 'estimate' ? ', estimated' : ''}).`;
      steps.push({ ...blank('lift', e.name, at, custom[key] ?? text), custom: key in custom, title: liftName(e), liftType: e.liftType, metres, seconds, rise: e.up, osm, key, edges, toward: e.name, towardType: e.liftType });
      at += metres;
      prevLift = seg.lift;
      return;
    }
    const nextLift = segs[i + 1]?.lift?.edge ?? null;
    const geom = seg.legs.flatMap((l) => l.geometry);
    let turn: Turn | null = null;
    if (prevLift) {
      const b0 = endBearing(prevLift.geometry), b1 = startBearing(geom);
      if (b0 != null && b1 != null) turn = classifyTurn(turnAngle(b0, b1));
    }
    // named runs in order, merged, ignoring very short pieces
    const via: { name: string; difficulty: Difficulty | null; metres: number }[] = [];
    for (const l of seg.legs) {
      if (l.edge.kind === 'link' || !l.edge.name) continue;
      const last = via[via.length - 1];
      if (last && last.name === l.edge.name) last.metres += l.metres;
      else via.push({ name: l.edge.name, difficulty: l.edge.difficulty, metres: l.metres });
    }
    const mainVia = via.filter((v) => v.metres >= 150 || via.length <= 2);
    const diff = hardest(seg.legs.map((l) => l.edge.difficulty));
    const target = nextLift ? `the ${liftName(nextLift)}` : route.destination.label;
    const viaText = mainVia.length ? ` via ${mainVia.map((v) => `${v.name}${v.difficulty ? ` (${v.difficulty})` : ''}`).join(', ')}` : diff ? ` on ${diff} pistes` : '';
    const onlyWalk = seg.legs.every((l) => l.edge.kind === 'link');
    const verb = onlyWalk ? 'walk' : 'ski';
    const lead = prevLift
      ? `Leave the ${liftName(prevLift.edge)}${turn && turn !== 'straight' ? `, ${turnText(turn)}` : ''} and ${verb}`
      : `From ${startLabel}, ${route.startAccess ? `walk about ${fmtDistance(startMetres)} to the piste, then ` : ''}${verb}`;
    const key = `ski:${prevLift?.edge.osm ?? 'start'}>${nextLift?.osm ?? 'end'}`;
    const text = `${lead} to ${target}${viaText} (${fmtDistance(metres)}).`;
    steps.push({
      ...blank('ski', null, at, custom[key] ?? text), custom: key in custom, title: target, difficulty: diff, metres, seconds,
      drop: seg.legs.reduce((t, l) => t + l.edge.down * (l.metres / Math.max(1, l.edge.metres)), 0), turn, osm, key, edges,
      toward: nextLift?.name ?? route.destination.label, towardType: nextLift?.liftType ?? null, via: mainVia, derived: seg.legs.some((l) => l.edge.kind === 'link'),
    });
    at += metres;
  });
  if (segs.length && segs[segs.length - 1].lift && route.endAccess) {
    const m = route.endAccess.metres;
    steps.push({ ...blank('ski', null, at, `Leave the ${liftName(segs[segs.length - 1].lift!.edge)} and walk about ${fmtDistance(m)} to ${route.destination.label}.`), metres: m, seconds: route.endAccess.seconds, key: 'walk:end', edges: [], toward: route.destination.label, via: [] });
    at += m;
  }
  steps.push({ ...blank('arrive', route.destination.label, at, `You have arrived at ${route.destination.label}.`), key: 'arrive' });
  for (let i = 0; i < steps.length - 1; i++) steps[i].next = steps[i + 1].text;
  return steps;
}

// ---------- voice ----------
export type VoiceLang = 'en-GB' | 'fr-FR';
const FR_LIFT: Record<string, string> = { cable_car: 'téléphérique', gondola: 'télécabine', mixed_lift: 'télémix', chair_lift: 'télésiège', drag_lift: 'téléski', 't-bar': 'téléski', 'j-bar': 'téléski', platter: 'téléski', rope_tow: 'fil-neige', magic_carpet: 'tapis', funicular: 'funiculaire' };
const FR_DIFF: Record<Difficulty, string> = { green: 'verte', blue: 'bleue', red: 'rouge', black: 'noire' };
const FR_TURN: Record<Turn, string> = { straight: 'continuez tout droit', 'keep-left': 'restez à gauche', 'keep-right': 'restez à droite', left: 'tournez à gauche', right: 'tournez à droite', 'sharp-left': 'tournez franchement à gauche', 'sharp-right': 'tournez franchement à droite', back: 'faites demi-tour' };

/** A spoken phrase split into parts so lift/piste names can be voiced by a French voice. */
export interface Phrase { parts: { text: string; name?: boolean }[] }
export const phraseText = (p: Phrase) => p.parts.map((x) => x.text).join('');

function stepObject(s: Step, lang: VoiceLang): { text: string; name?: boolean }[] {
  const nm = s.name ? [{ text: s.name, name: true }] : [];
  if (lang === 'fr-FR') {
    if (s.kind === 'lift') return [{ text: `le ${FR_LIFT[s.liftType ?? ''] ?? 'remontée'} ` }, ...nm];
    if (s.kind === 'piste') return [{ text: `la piste ${s.difficulty ? FR_DIFF[s.difficulty] : ''} ` }, ...nm];
    return [{ text: 'le chemin de liaison' }];
  }
  if (s.kind === 'lift') return [{ text: 'the ' }, ...nm, { text: ` ${LIFT_LABEL[s.liftType ?? ''] ?? 'lift'}` }];
  if (s.kind === 'piste') return [{ text: 'the ' }, ...nm, { text: ` ${s.difficulty ?? ''} piste` }];
  return [{ text: 'the link path' }];
}

/** Announcement for the manoeuvre at the start of `s`, `metres` ahead (0 = now). */
export function announce(s: Step, metres: number, lang: VoiceLang = 'en-GB', precise = true): Phrase {
  const p = announceRaw(s, metres, lang, precise);
  const first = p.parts.find((x) => x.text.trim());
  if (first && !first.name) first.text = first.text.replace(/^(\s*)(\p{L})/u, (_m, sp: string, c: string) => sp + c.toUpperCase());
  return p;
}
function announceRaw(s: Step, metres: number, lang: VoiceLang, precise: boolean): Phrase {
  if (s.custom) return { parts: [{ text: (metres > 0 ? (lang === 'fr-FR' ? `Dans ${Math.round(metres / 10) * 10} mètres. ` : `In ${Math.round(metres / 10) * 10} metres. `) : '') + s.text }] };
  const fr = lang === 'fr-FR';
  const dist = metres > 0 ? (fr ? `Dans ${Math.round(metres / 10) * 10} mètres, ` : `In ${Math.round(metres / 10) * 10} metres, `) : '';
  const obj = stepObject(s, lang);
  if (s.kind === 'arrive') return { parts: [{ text: dist }, { text: fr ? 'vous êtes arrivé à destination' : 'you have arrived at ' }, ...(fr ? [] : [{ text: s.name ?? 'your destination', name: true }]), { text: '.' }] };
  if (s.kind === 'lift') return { parts: [{ text: dist }, { text: fr ? 'prenez ' : 'take ' }, ...obj, { text: fr ? ' vers le sommet.' : ' up.' }] };
  if (s.kind === 'ski') {
    const target = s.toward ? [{ text: s.toward, name: true }] : [];
    const kind = s.towardType ? (fr ? FR_LIFT[s.towardType] ?? 'remontée' : LIFT_LABEL[s.towardType] ?? 'lift') : null;
    const turn = precise && s.turn && s.turn !== 'straight' ? (fr ? `${FR_TURN[s.turn]}, puis ` : `${turnText(s.turn)} and `) : '';
    const first = s.via?.[0];
    const viaParts = first ? [{ text: fr ? ' par la piste ' : ' via ' }, { text: first.name, name: true }] : [];
    if (fr) return { parts: [{ text: dist }, { text: `${turn}descendez ${kind ? `jusqu’au ${kind} ` : 'jusqu’à '}` }, ...target, ...viaParts, { text: '.' }] };
    return { parts: [{ text: dist }, { text: `${turn}ski to ${kind ? 'the ' : ''}` }, ...target, ...(kind ? [{ text: ` ${kind}` }] : []), ...viaParts, { text: '.' }] };
  }
  if (s.kind === 'piste' || s.kind === 'connection') {
    const turn = precise && s.turn && s.turn !== 'straight' ? (fr ? FR_TURN[s.turn] : turnText(s.turn)) : fr ? 'suivez' : 'follow';
    const verb = precise && s.turn && s.turn !== 'straight' ? (fr ? `${turn} sur ` : `${turn} onto `) : fr ? `${turn} ` : `${turn} `;
    return { parts: [{ text: dist }, { text: verb }, ...obj, { text: '.' }] };
  }
  return { parts: [{ text: dist + (fr ? 'continuez.' : 'continue.') }] };
}
export const REROUTE_PHRASE: Record<VoiceLang, string> = { 'en-GB': 'You have left the route. Recalculating.', 'fr-FR': 'Vous avez quitté l’itinéraire. Nouveau calcul.' };

// ---------- progression ----------
export interface NavState {
  routeId: number;
  progress: number;
  offRouteCount: number;
  announced: Set<string>;
  lastSpoken: Phrase | null;
  arrived: boolean;
}
export const newNavState = (routeId = 0): NavState => ({ routeId, progress: 0, offRouteCount: 0, announced: new Set(), lastSpoken: null, arrived: false });

export interface NavUpdate {
  progress: number;
  remainingMetres: number;
  offRoute: number;
  stepIndex: number;
  nextStep: Step | null;
  toNext: number;
  speak: Phrase[];
  reroute: boolean;
  arrived: boolean;
  reliable: boolean;
}
/** Advance-warning distance: at least 100 m, or ~10 s of travel at the current speed. */
export const advanceDistance = (speed: number | null | undefined) => Math.max(100, Math.min(400, (speed ?? 0) * 10));

/**
 * Feed one fix into the navigator. Unreliable fixes (poor accuracy) update nothing that could
 * trigger rerouting or precise turn instructions.
 */
export function navUpdate(route: Route, steps: Step[], st: NavState, fix: { lat: number; lon: number; accuracy: number; speed?: number | null }, lang: VoiceLang = 'en-GB'): NavUpdate {
  const total = lineLength(route.geometry);
  const p: LngLat = [fix.lon, fix.lat];
  const reliable = fix.accuracy <= 30;
  // project near the previous progress to avoid jumping to a later loop of the route
  const pr = projectOnLine(route.geometry, p);
  let progress = pr.along;
  if (progress < st.progress - 50) progress = st.progress; // never go backwards on noise
  const offRoute = pr.distance;
  const offThreshold = Math.max(40, fix.accuracy * 1.5);
  if (reliable && offRoute > offThreshold) st.offRouteCount++;
  else if (offRoute <= offThreshold) st.offRouteCount = 0;
  const reroute = reliable && st.offRouteCount >= 3;
  if (!reroute) st.progress = Math.max(st.progress, progress);
  const idx = steps.findIndex((s) => s.at > st.progress + 1);
  const nextStep = idx >= 0 ? steps[idx] : null;
  const toNext = nextStep ? nextStep.at - st.progress : 0;
  const speak: Phrase[] = [];
  const arrived = !st.arrived && (total - st.progress < 30 || (distance(p, route.destination.point) < 35 && reliable));
  if (arrived) {
    st.arrived = true;
    speak.push(announce(steps[steps.length - 1], 0, lang));
  } else if (nextStep && !reroute && !st.arrived) {
    const adv = advanceDistance(fix.speed);
    const key1 = `${idx}:advance`, key2 = `${idx}:now`;
    if (toNext <= 40 && !st.announced.has(key2)) {
      st.announced.add(key2); st.announced.add(key1);
      speak.push(announce(nextStep, 0, lang, reliable));
    } else if (toNext <= adv && toNext > 40 && !st.announced.has(key1) && nextStep.kind !== 'arrive') {
      st.announced.add(key1);
      speak.push(announce(nextStep, toNext, lang, reliable));
    }
  }
  if (reroute) speak.push({ parts: [{ text: REROUTE_PHRASE[lang] }] });
  if (speak.length) st.lastSpoken = speak[speak.length - 1];
  return { progress: st.progress, remainingMetres: Math.max(0, total - st.progress), offRoute, stepIndex: idx < 0 ? steps.length - 1 : Math.max(0, idx - 1), nextStep, toNext, speak, reroute, arrived: st.arrived, reliable };
}

/** Estimated seconds remaining from progress (by step timing). */
export function remainingSeconds(steps: Step[], progress: number): number {
  let s = 0;
  for (const st of steps) {
    if (!st.metres) continue;
    const end = st.at + st.metres;
    if (end <= progress) continue;
    const frac = st.at >= progress ? 1 : (end - progress) / st.metres;
    s += st.seconds * frac;
  }
  return s;
}

// ---------- simulation ----------
/** Simulated fix after `elapsed` route-seconds along the route (lifts and pistes at their estimated speeds). */
export function simulatePosition(route: Route, elapsed: number, offsetMetres = 0): { lat: number; lon: number; heading: number; speed: number; accuracy: number; done: boolean } {
  type Piece = { geom: LngLat[]; secs: number; metres: number };
  const pieces: Piece[] = [];
  if (route.startAccess) pieces.push({ geom: [route.startAccess.from, route.startAccess.to], secs: route.startAccess.seconds, metres: route.startAccess.metres });
  for (const l of route.legs) pieces.push({ geom: l.geometry, secs: l.seconds, metres: l.metres });
  if (route.endAccess) pieces.push({ geom: [route.endAccess.from, route.endAccess.to], secs: route.endAccess.seconds, metres: route.endAccess.metres });
  let t = elapsed;
  for (const pc of pieces) {
    if (t <= pc.secs) {
      const len = lineLength(pc.geom);
      const { point, bearing: b } = pointAlong(pc.geom, (t / Math.max(1, pc.secs)) * len);
      const off = offset(point, b + 90, offsetMetres);
      return { lat: off[1], lon: off[0], heading: b, speed: len / Math.max(1, pc.secs), accuracy: 5, done: false };
    }
    t -= pc.secs;
  }
  const end = route.geometry[route.geometry.length - 1];
  return { lat: end[1], lon: end[0], heading: 0, speed: 0, accuracy: 5, done: true };
}
export function offset(p: LngLat, bearingDeg: number, metres: number): LngLat {
  if (!metres) return p;
  const b = (bearingDeg * Math.PI) / 180;
  const dLat = (metres * Math.cos(b)) / 111320;
  const dLon = (metres * Math.sin(b)) / (111320 * Math.cos((p[1] * Math.PI) / 180));
  return [p[0] + dLon, p[1] + dLat];
}
