import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import GeoMap from '../components/GeoMap';
import PanoramaRouteMap from '../components/PanoramaRouteMap';
import LocationPicker from '../components/LocationPicker';
import { displayName, holiday, restaurants } from '../data';
import navLocations from '../data/nav-locations.json';
import {
  edgeTitle, endAnchors, facilityAnchors, loadNetwork, matchFix, nearestFacilities, routeToTargets, routeVia, startAnchors,
  type Anchor, type FacilityCategory, type MatchCandidate, type Network, type Route, type RouteFailure, type RouteOptions, type Target,
} from '../services/skiNetwork';
import { buildCompactSteps, buildSteps, fmtDistance, fmtDuration, navUpdate, newNavState, remainingSeconds, simulatePosition, announce, type NavState, type Phrase, type Step } from '../services/navigation';
import { buildLocationIndex, type LocationOption } from '../services/locations';
import { examplePhrase, listVoices, rankedVoices, speak, voiceScore, speechAvailable, stopSpeech, textLang } from '../services/voice';
import { deleteSavedRoute, saveRoute, updateSettings, useUserData, type SavedRoute } from '../state/userData';
import { liveStatusLookup, useLiveStatus } from '../services/liftStatus';

type NavLoc = { lat: number; lon: number; osm?: string; status: string; note?: string; source?: string } | null;
const LOCS = navLocations as { restaurants: Record<string, NavLoc>; places: Record<string, NavLoc> };

const QUICK: { cat: FacilityCategory; label: string; icon: string }[] = [
  { cat: 'restaurant', label: 'Nearest restaurant', icon: '🍽' },
  { cat: 'toilet', label: 'Nearest toilet', icon: '🚻' },
  { cat: 'first-aid', label: 'Nearest first aid', icon: '⛑' },
  { cat: 'information', label: 'Nearest information', icon: 'ℹ️' },
];

type Dest = { kind: 'place'; option: LocationOption } | { kind: 'nearest'; cat: FacilityCategory };
type Result = { routes: Route[]; startLabel: string } | (RouteFailure & { startLabel: string });

/** Numbered restaurants and hotel as location options (only those with a mapped position). */
function favouriteOptions(): LocationOption[] {
  const out: LocationOption[] = [];
  const hotel = LOCS.places['belambra-neige-et-ciel'];
  if (hotel) out.push({ id: 'hotel', label: holiday.accommodation, detail: 'Our hotel · Return to hotel', kind: 'favourite', lat: hotel.lat, lon: hotel.lon, category: 'hotel' });
  for (const [id, loc] of Object.entries(LOCS.places)) {
    if (!loc || id === 'belambra-neige-et-ciel') continue;
    out.push({ id: `place:${id}`, label: loc.note?.split('|')[0] ?? id, detail: 'Start point', kind: 'favourite', lat: loc.lat, lon: loc.lon });
  }
  for (const r of restaurants) {
    const loc = LOCS.restaurants[r.id];
    if (!loc) continue;
    out.push({ id: `r:${r.id}`, label: `${r.number}. ${displayName(r)}`, detail: `${r.area} · our restaurant ${r.number}`, kind: 'favourite', lat: loc.lat, lon: loc.lon, category: 'restaurant', restaurantId: r.id });
  }
  return out;
}

export default function NavigatePage() {
  const user = useUserData();
  const s = user.settings;
  const [params, setParams] = useSearchParams();
  const [net, setNet] = useState<Network | null>(null);
  const [netError, setNetError] = useState('');
  useEffect(() => { loadNetwork().then(setNet, (e) => setNetError(String(e.message ?? e))); }, []);
  const favourites = useMemo(favouriteOptions, []);
  const index = useMemo(() => (net ? buildLocationIndex(net, favourites) : favourites), [net, favourites]);

  // ----- start point -----
  const [start, setStart] = useState<LocationOption | null>(() => {
    const from = params.get('from');
    const f = from ? favourites.find((o) => o.id === `r:${from}` || o.id === from) : null;
    if (f) return f;
    return s.lastStart ? { id: 'last', label: s.lastStart.label, detail: 'Your last starting point', kind: s.lastStart.kind as LocationOption['kind'], lat: s.lastStart.lat, lon: s.lastStart.lon } : null;
  });
  const [pickOnMap, setPickOnMap] = useState(false);
  const chooseStart = (o: LocationOption | null) => {
    setStart(o);
    setGpsStart(null);
    if (o) updateSettings({ lastStart: { label: o.label, lat: o.lat, lon: o.lon, kind: o.kind } });
  };

  // ----- GPS -----
  const watch = useRef<number | null>(null);
  const [tracking, setTracking] = useState(false);
  const [fix, setFix] = useState<GeolocationPosition | null>(null);
  const [gpsError, setGpsError] = useState('');
  const [denied, setDenied] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [gpsStart, setGpsStart] = useState<{ anchors: Anchor[]; label: string; lat: number; lon: number } | null>(null);
  const [ambiguous, setAmbiguous] = useState<MatchCandidate[] | null>(null);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  const stopGps = useCallback(() => { if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); watch.current = null; setTracking(false); }, []);
  useEffect(() => stopGps, [stopGps]);
  const startGps = useCallback(() => {
    if (!('geolocation' in navigator)) { setGpsError('Location services are not available in this browser.'); return; }
    if (watch.current !== null) return;
    setGpsError(''); setDenied(false); setTracking(true);
    watch.current = navigator.geolocation.watchPosition(
      (p) => { setFix(p); setNow(Date.now()); setGpsError(''); },
      (e) => {
        if (e.code === 1) { setDenied(true); setGpsError('Location permission was declined.'); stopGps(); }
        else setGpsError(e.code === 3 ? 'Still waiting for a location fix…' : e.message || 'Location unavailable.');
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  }, [stopGps]);
  const fixAge = fix ? Math.max(0, Math.round((now - fix.timestamp) / 1000)) : null;

  // ----- destination -----
  const initialDest = (): Dest | null => {
    const d = params.get('destination');
    if (!d) return null;
    const m = /^nearest-(restaurant|toilet|first-aid|information)$/.exec(d);
    if (m) return { kind: 'nearest', cat: m[1] as FacilityCategory };
    const id = d === 'hotel' ? 'hotel' : `r:${d}`;
    const o = favourites.find((f) => f.id === id);
    return o ? { kind: 'place', option: o } : null;
  };
  const [dest, setDest] = useState<Dest | null>(initialDest);
  const missingDest = params.get('destination') && !dest ? params.get('destination') : null;

  // ----- routing -----
  const [mode, setMode] = useState<'planning' | 'live'>('planning');
  const live = useLiveStatus();
  const [result, setResult] = useState<Result | null>(null);
  const [chosen, setChosen] = useState(0);
  const [returnTrip, setReturnTrip] = useState<string | null>(null);
  const [overridePrefs, setOverridePrefs] = useState<Partial<RouteOptions> | null>(null);
  type RouteEdit = { avoid: string[]; via: LocationOption[]; custom: Record<string, string> };
  const emptyEdit: RouteEdit = { avoid: [], via: [], custom: {} };
  const [routeEdit, setRouteEdit] = useState<RouteEdit>(emptyEdit);
  const [editing, setEditing] = useState(false);
  const [detailed, setDetailed] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const opts = useCallback((): RouteOptions => ({
    mode, excludeBlack: s.excludeBlack, excludeRed: s.excludeRed, pace: s.pace, now: Date.now(),
    status: mode === 'live' ? liveStatusLookup(live) : undefined,
    avoid: net ? new Set(net.edges.filter((e) => e.osm && s.manualClosures.includes(e.osm)).map((e) => e.i)) : undefined,
    ...overridePrefs,
  }), [mode, s.excludeBlack, s.excludeRed, s.pace, s.manualClosures, live, net, overridePrefs]);
  const withEdit = (o: RouteOptions, edit: RouteEdit): RouteOptions => {
    if (!net || !edit.avoid.length) return o;
    const avoid = new Set(o.avoid ?? []);
    for (const e of net.edges) if (e.osm && edit.avoid.includes(e.osm)) avoid.add(e.i);
    return { ...o, avoid };
  };

  const startInfo = (): { anchors: Anchor[]; label: string; lat: number; lon: number } | null => {
    if (!net) return null;
    if (gpsStart) return gpsStart;
    if (!start) return null;
    return { anchors: startAnchors(net, [start.lon, start.lat], start.kind === 'place' || start.kind === 'favourite' || start.kind === 'hotel' ? 300 : 150), label: start.label, lat: start.lat, lon: start.lon };
  };

  const calculate = (d: Dest | null = dest, override = overridePrefs, edit: RouteEdit = routeEdit) => {
    if (!net) return;
    const st = startInfo();
    if (!st) { setResult({ reason: 'Choose a starting point first.', detail: ['Use your location, search for a lift, piste, village or restaurant, or tap Pick on map.'], startLabel: '' }); return; }
    if (!d) { setResult({ reason: 'Choose a destination.', detail: [], startLabel: st.label }); return; }
    const o = withEdit({ ...opts(), ...override }, edit);
    let res: { routes: Route[] } | RouteFailure;
    if (d.kind === 'nearest') res = nearestFacilities(net, st.anchors, d.cat, o, 5);
    else {
      const target: Target = { label: d.option.label.replace(/^\d+\.\s*/, ''), anchors: d.option.category ? facilityAnchors(net, d.option, d.option.category) : endAnchors(net, [d.option.lon, d.option.lat], 150) };
      res = edit.via.length ? routeVia(net, st.anchors, edit.via.map((v) => ({ label: v.label, point: [v.lon, v.lat] as [number, number] })), target, o) : routeToTargets(net, st.anchors, [target], o);
    }
    setResult({ ...res, startLabel: st.label });
    setChosen(0);
    stopSim();
    setNavigating(false);
    setReturnTrip(null);
    if ('routes' in res && res.routes[0] && d.kind === 'place' && d.option.id !== 'hotel') {
      const hotel = favourites.find((f) => f.id === 'hotel');
      if (hotel) {
        const back = routeToTargets(net, endAnchors(net, res.routes[0].destination.point, 250).length ? startAnchors(net, res.routes[0].destination.point, 250) : [], [{ label: hotel.label, anchors: facilityAnchors(net, hotel, 'hotel') }], o);
        setReturnTrip('routes' in back ? `Return to hotel is possible: about ${fmtDuration(back.routes[0].seconds)} via ${[...new Set(back.routes[0].legs.filter((l) => l.edge.kind === 'lift' && l.edge.name).map((l) => l.edge.name))].join(', ') || 'pistes only'}.` : `Return to hotel: ${back.reason}`);
      }
    }
  };

  // auto-calculate for one-button navigation (from the piste map or quick buttons)
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRan.current || !net || !params.get('start')) return;
    if (!dest) return;
    autoRan.current = true;
    if (!start && !gpsStart) {
      // no known start: try location once (the user pressed Navigate to here)
      startGps();
      return;
    }
    if (params.get('from') || !navigator.permissions?.query) { calculate(); return; }
    // If location is already allowed, prefer the real position; otherwise use the saved start.
    navigator.permissions.query({ name: 'geolocation' as PermissionName }).then(
      (p) => {
        if (p.state !== 'granted') { calculate(); return; }
        setStart(null);
        startGps();
        window.setTimeout(() => { if (waitingForAuto.current) { waitingForAuto.current = false; setStart(savedStart); calculateLater.current = true; } }, 12000);
      },
      () => calculate(),
    );
  }, [net]); // eslint-disable-line react-hooks/exhaustive-deps

  // When GPS fixes arrive and no manual start is chosen, locate the user on the network.
  useEffect(() => {
    if (!net || !fix || navigating) return;
    const f = { lat: fix.coords.latitude, lon: fix.coords.longitude, accuracy: fix.coords.accuracy, heading: fix.coords.heading, speed: fix.coords.speed, timestamp: fix.timestamp };
    if (start && !params.get('start')) return; // manual start wins until the user chooses GPS
    const m = matchFix(net, f);
    if (m.status === 'matched') {
      setAmbiguous(null);
      const label = `My location (${edgeTitle(m.candidate.edge)})`;
      setGpsStart({ anchors: m.anchors, label, lat: f.lat, lon: f.lon });
    } else if (m.status === 'ambiguous') setAmbiguous(m.candidates);
    else if (m.status === 'off-network' && f.accuracy <= 50) {
      const anchors = startAnchors(net, [f.lon, f.lat], 300);
      setGpsStart(anchors.length ? { anchors, label: 'My location (off piste network: nearest access)', lat: f.lat, lon: f.lon } : null);
    }
  }, [fix, net]); // eslint-disable-line react-hooks/exhaustive-deps
  const waitingForAuto = useRef(true);
  const calculateLater = useRef(false);
  const savedStart = useMemo<LocationOption | null>(() => (s.lastStart ? { id: 'last', label: s.lastStart.label, detail: 'Your last starting point', kind: s.lastStart.kind as LocationOption['kind'], lat: s.lastStart.lat, lon: s.lastStart.lon } : null), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (calculateLater.current && start) { calculateLater.current = false; calculate(); } }, [start]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (gpsStart && waitingForAuto.current && params.get('start') && dest && !result) { waitingForAuto.current = false; calculate(); }
  }, [gpsStart]); // eslint-disable-line react-hooks/exhaustive-deps

  // recalculate after the user marks a section closed
  const closuresCount = useRef(s.manualClosures.length);
  useEffect(() => { if (closuresCount.current !== s.manualClosures.length) { closuresCount.current = s.manualClosures.length; if (result) calculate(); } }, [s.manualClosures.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const route = result && 'routes' in result ? result.routes[chosen] ?? null : null;
  const steps = useMemo(() => (route ? (detailed ? buildSteps(net, route, result?.startLabel || 'start') : buildCompactSteps(route, result?.startLabel || 'start', routeEdit.custom)) : []), [route, net, result?.startLabel, detailed, routeEdit.custom]);
  const applyEdit = (next: RouteEdit) => { setRouteEdit(next); calculate(dest, overridePrefs, next); };
  const removeStage = (st: Step) => {
    if (!net || !st.edges?.length) return;
    const osm = st.kind === 'lift' ? st.osm : [...new Set(st.edges.map((i) => net.edges[i]).filter((e) => e.kind === 'piste' && e.osm).map((e) => e.osm!))];
    if (!osm.length) return;
    applyEdit({ ...routeEdit, avoid: [...new Set([...routeEdit.avoid, ...osm])] });
  };
  const openSaved = (r: SavedRoute) => {
    const startOpt: LocationOption = { id: `saved-start:${r.id}`, label: r.start.label, detail: 'Saved route start', kind: r.start.kind as LocationOption['kind'], lat: r.start.lat, lon: r.start.lon };
    const destOpt: LocationOption = { id: `saved-dest:${r.id}`, label: r.destination.label, detail: 'Saved route destination', kind: r.destination.kind as LocationOption['kind'], lat: r.destination.lat, lon: r.destination.lon, category: r.destination.category as FacilityCategory | undefined, restaurantId: r.destination.restaurantId };
    const edit: RouteEdit = { avoid: r.avoid, via: r.via.map((v, i) => ({ id: `via:${i}`, label: v.label, detail: 'Stop', kind: v.kind as LocationOption['kind'], lat: v.lat, lon: v.lon })), custom: r.custom };
    const d: Dest = { kind: 'place', option: destOpt };
    setStart(startOpt); setGpsStart(null); setDest(d); setRouteEdit(edit); setSavedId(r.id); setEditing(false);
    const prefs = { excludeBlack: r.excludeBlack, excludeRed: r.excludeRed };
    setOverridePrefs(prefs);
    pendingSaved.current = { d, prefs, edit };
  };
  const pendingSaved = useRef<{ d: Dest; prefs: Partial<RouteOptions>; edit: RouteEdit } | null>(null);
  useEffect(() => { const p = pendingSaved.current; if (p && start) { pendingSaved.current = null; calculate(p.d, p.prefs, p.edit); } }, [start]); // eslint-disable-line react-hooks/exhaustive-deps
  const doSave = (name: string) => {
    if (!route || !result || !('routes' in result) || dest?.kind !== 'place') return;
    const st = gpsStart ? { label: 'My location', lat: gpsStart.lat, lon: gpsStart.lon, kind: 'coordinates' } : start ? { label: start.label, lat: start.lat, lon: start.lon, kind: start.kind } : null;
    if (!st) return;
    const id = savedId ?? `r${Date.now().toString(36)}`;
    saveRoute({
      id, name: name.trim() || `${st.label} → ${dest.option.label}`, savedAt: new Date().toISOString(), start: st,
      destination: { label: dest.option.label, lat: dest.option.lat, lon: dest.option.lon, kind: dest.option.kind, category: dest.option.category, restaurantId: dest.option.restaurantId },
      via: routeEdit.via.map((v) => ({ label: v.label, lat: v.lat, lon: v.lon, kind: v.kind })), avoid: routeEdit.avoid, custom: routeEdit.custom,
      excludeBlack: (overridePrefs?.excludeBlack ?? s.excludeBlack), excludeRed: (overridePrefs?.excludeRed ?? s.excludeRed),
      summary: { seconds: route.seconds, metres: route.metres, lifts: [...new Set(route.legs.filter((l) => l.edge.kind === 'lift' && l.edge.name).map((l) => l.edge.name!))] },
    });
    setSavedId(id);
  };

  // ----- navigation / simulation -----
  const [navigating, setNavigating] = useState(false);
  const navState = useRef<NavState>(newNavState());
  const [navInfo, setNavInfo] = useState<ReturnType<typeof navUpdate> | null>(null);
  const [lastPhrase, setLastPhrase] = useState<Phrase | null>(null);
  const [sim, setSim] = useState<{ running: boolean; elapsed: number; factor: number; override: [number, number] | null } | null>(null);
  const simTimer = useRef<number | null>(null);
  const [simPos, setSimPos] = useState<{ lat: number; lon: number; heading: number; speed: number; accuracy: number } | null>(null);
  const [rerouteMsg, setRerouteMsg] = useState('');
  function stopSim() { if (simTimer.current) window.clearInterval(simTimer.current); simTimer.current = null; setSim(null); setSimPos(null); }
  const say = (p: Phrase) => { setLastPhrase(p); speak(p, s.voice); };

  const handleFix = (f: { lat: number; lon: number; accuracy: number; heading?: number | null; speed?: number | null }, r: Route) => {
    const u = navUpdate(r, steps, navState.current, f, textLang(s.voice.lang));
    setNavInfo(u);
    for (const p of u.speak) say(p);
    if (u.reroute && net) reroute(f);
    if (u.arrived) { stopSimTimer(); }
  };
  const stopSimTimer = () => { if (simTimer.current) window.clearInterval(simTimer.current); simTimer.current = null; setSim((x) => (x ? { ...x, running: false } : x)); };
  const reroute = (f: { lat: number; lon: number; accuracy: number; heading?: number | null; speed?: number | null }) => {
    if (!net || !result || !('routes' in result) || !route) return;
    const m = matchFix(net, { ...f, timestamp: Date.now() });
    const anchors = m.status === 'matched' || m.status === 'ambiguous' ? m.anchors : startAnchors(net, [f.lon, f.lat], 200);
    const target: Target = { label: route.destination.label, anchors: route.destination.facility ? facilityAnchors(net, route.destination.facility, route.destination.facility.c) : endAnchors(net, route.destination.point, 150), facility: route.destination.facility };
    const res = routeToTargets(net, anchors, [target], opts());
    if ('routes' in res) {
      setResult({ routes: res.routes, startLabel: 'Rerouted position' });
      setChosen(0);
      navState.current = newNavState(Date.now());
      setRerouteMsg(`Route recalculated at ${new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })}. New estimate ${fmtDuration(res.routes[0].seconds)}.`);
      if (sim) setSim((x) => (x ? { ...x, elapsed: 0, override: null } : x));
    } else setRerouteMsg(`Could not reroute: ${res.reason}`);
  };

  // simulation ticks
  useEffect(() => {
    if (!sim?.running || !route) return;
    simTimer.current = window.setInterval(() => {
      setSim((x) => {
        if (!x) return x;
        const elapsed = x.elapsed + x.factor;
        const p = x.override ? { lat: x.override[1], lon: x.override[0], heading: 0, speed: 3, accuracy: 6, done: false } : simulatePosition(route, elapsed);
        setSimPos(p);
        handleFix(p, route);
        return { ...x, elapsed };
      });
    }, 1000);
    return () => { if (simTimer.current) window.clearInterval(simTimer.current); simTimer.current = null; };
  }, [sim?.running, sim?.factor, route]); // eslint-disable-line react-hooks/exhaustive-deps

  // real GPS navigation
  useEffect(() => {
    if (!navigating || sim || !fix || !route) return;
    handleFix({ lat: fix.coords.latitude, lon: fix.coords.longitude, accuracy: fix.coords.accuracy, heading: fix.coords.heading, speed: fix.coords.speed }, route);
  }, [fix]); // eslint-disable-line react-hooks/exhaustive-deps

  const startNavigation = (simulate: boolean) => {
    if (!route) return;
    navState.current = newNavState(Date.now());
    setNavInfo(null);
    setRerouteMsg('');
    setNavigating(true);
    if (simulate) { setSim({ running: true, elapsed: 0, factor: 5, override: null }); }
    else { stopSim(); startGps(); }
    if (steps[1]) say(announce(steps[1], 0, textLang(s.voice.lang)));
  };
  const deviate = () => {
    if (!net || !route || !simPos) return;
    // jump onto a nearby mapped run that is not on the route
    const onRoute = new Set(route.legs.map((l) => l.edge.i));
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (const e of net.edges) {
      if (onRoute.has(e.i) || e.kind !== 'piste') continue;
      const mid = e.geometry[Math.floor(e.geometry.length / 2)];
      const d = Math.hypot((mid[0] - simPos.lon) * 78000, (mid[1] - simPos.lat) * 111000);
      if (d > 150 && d < bestD) { bestD = d; best = mid; }
    }
    if (best) setSim((x) => (x ? { ...x, override: best } : x));
  };

  const voices = useVoices();
  const posForMap = simPos ? { ...simPos, simulated: true } : fix ? { lat: fix.coords.latitude, lon: fix.coords.longitude, accuracy: fix.coords.accuracy, heading: fix.coords.heading } : null;
  const [recentre, setRecentre] = useState(0);
  const [mapKind, setMapKind] = useState<'geo' | 'official'>(() => (localStorage.getItem('pns-nav-map') === 'official' ? 'official' : 'geo'));
  useEffect(() => { localStorage.setItem('pns-nav-map', mapKind); }, [mapKind]);
  const quick = (cat: FacilityCategory) => { const d: Dest = { kind: 'nearest', cat }; setDest(d); setOverridePrefs(null); setRouteEdit(emptyEdit); setSavedId(null); setParams({ destination: `nearest-${cat}` }, { replace: true }); calculate(d, null, emptyEdit); };
  const returnToHotel = () => {
    const hotel = favourites.find((f) => f.id === 'hotel');
    if (!hotel) return;
    const d: Dest = { kind: 'place', option: hotel };
    setDest(d); setOverridePrefs(null); setRouteEdit(emptyEdit); setSavedId(null); setParams({ destination: 'hotel' }, { replace: true }); calculate(d, null, emptyEdit);
  };

  return (
    <section className="nav-page">
      <h1>PNS Navigate</h1>
      <p className="notice small">Stop skiing before using the screen. Location stays on this device. Routes follow mapped pistes and lifts only, never off-piste.</p>

      <div className="quick-row" role="group" aria-label="Nearest facility">
        {QUICK.map((q) => <button key={q.cat} type="button" className="quick" onClick={() => quick(q.cat)} disabled={!net}><span aria-hidden="true">{q.icon}</span> {q.label}</button>)}
        <button type="button" className="quick" onClick={returnToHotel} disabled={!net}><span aria-hidden="true">🏨</span> Return to hotel</button>
        <a className="quick emergency" href="tel:112">📞 Emergency 112</a>
      </div>
      {dest?.kind === 'nearest' && dest.cat === 'first-aid' && <p className="notice small" role="note">First aid navigation is not a substitute for help. In an emergency call 112 or the ski patrol (pisteurs-secouristes). Stay with an injured skier and mark the spot with crossed skis above them.</p>}

      {netError && <p role="alert" className="notice">Ski network could not be loaded: {netError}. If you are offline and have not opened this page before, connect once to download it.</p>}
      {!net && !netError && <p>Loading the Three Valleys ski network…</p>}

      <div className="nav-grid">
        <div className="nav-controls">
          <LocationPicker
            label="From"
            value={gpsStart ? { id: 'gps', label: gpsStart.label, detail: fix ? `GPS ±${Math.round(fix.coords.accuracy)} m` : 'GPS', kind: 'coordinates', lat: gpsStart.lat, lon: gpsStart.lon } : start}
            index={index}
            onChange={chooseStart}
            placeholder="Reberty 2000, La Croisette, a lift, piste or 45.30, 6.54"
            extraButtons={<>
              <button type="button" onClick={() => { setStart(null); setGpsStart(null); setParams((p) => { p.set('start', '1'); return p; }, { replace: true }); startGps(); }}>{denied ? 'Ask for location again' : '📍 Use my location'}</button>
              <button type="button" className={pickOnMap ? 'on' : ''} aria-pressed={pickOnMap} onClick={() => { setMapKind('geo'); setPickOnMap((x) => !x); }}>{pickOnMap ? 'Tap the map now…' : '🗺 Pick on map'}</button>
            </>}
          />
          <LocationPicker
            label="To"
            value={dest?.kind === 'place' ? dest.option : dest?.kind === 'nearest' ? { id: 'n', label: QUICK.find((q) => q.cat === dest.cat)!.label, detail: 'Quickest reachable through the ski network', kind: 'facility', lat: 0, lon: 0 } : null}
            index={index}
            onChange={(o) => { setDest(o ? { kind: 'place', option: o } : null); setOverridePrefs(null); setRouteEdit(emptyEdit); setSavedId(null); }}
            placeholder="Eagle Nest, a restaurant, lift, village…"
          />
          {missingDest && <p className="notice small" role="alert">This restaurant does not yet have a checked map position, so PNS cannot navigate to it. See the note on the restaurant page.</p>}

          <fieldset className="prefs">
            <legend>Pistes</legend>
            <label className="switch"><input type="checkbox" checked={s.excludeBlack} onChange={(e) => { updateSettings({ excludeBlack: e.target.checked }); setOverridePrefs(null); }} /> Exclude black</label>
            <label className="switch"><input type="checkbox" checked={s.excludeRed} onChange={(e) => { updateSettings({ excludeRed: e.target.checked }); setOverridePrefs(null); }} /> Exclude red</label>
            <label>Pace <select value={s.pace} onChange={(e) => updateSettings({ pace: Number(e.target.value) })}><option value={0.75}>Relaxed</option><option value={1}>Normal</option><option value={1.25}>Fast</option></select></label>
          </fieldset>
          <div className="segmented" role="group" aria-label="Route type">
            <button type="button" className={mode === 'planning' ? 'on' : ''} aria-pressed={mode === 'planning'} onClick={() => setMode('planning')}>Planning route</button>
            <button type="button" className={mode === 'live' ? 'on' : ''} aria-pressed={mode === 'live'} onClick={() => setMode('live')}>Live route</button>
          </div>
          <p className="muted small">{mode === 'planning' ? 'Planning assumes normal operation and does not check whether lifts and pistes are open.' : `Live uses only lifts and pistes confirmed open by a current official source. ${live.note}`}</p>
          {s.manualClosures.length > 0 && <p className="small">You marked {s.manualClosures.length} lift/piste section(s) closed by hand; routes avoid them. <button type="button" className="link-button" onClick={() => updateSettings({ manualClosures: [] })}>Clear manual closures</button></p>}
          <details className="small"><summary>Official lift and piste status</summary><p>{live.note}</p><ul>{live.officialLinks.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer">{l.label}</a></li>)}</ul></details>
          <button type="button" className="button primary big" disabled={!net} onClick={() => calculate()}>Calculate route</button>
        </div>

        <div className="nav-map">
          <div className="segmented" role="group" aria-label="Map type">
            <button type="button" className={mapKind === 'geo' ? 'on' : ''} onClick={() => setMapKind('geo')}>Geographic map</button>
            <button type="button" className={mapKind === 'official' ? 'on' : ''} onClick={() => setMapKind('official')}>Official piste map</button>
          </div>
          {mapKind === 'official' ? (
            <PanoramaRouteMap
              route={route}
              progress={navInfo?.progress ?? 0}
              start={gpsStart ?? start}
              destination={route ? { lat: route.destination.point[1], lon: route.destination.point[0], label: route.destination.label } : dest?.kind === 'place' ? dest.option : null}
              position={posForMap}
              follow={navigating}
            />
          ) : <GeoMap
            network={net}
            route={route}
            progress={navInfo?.progress ?? 0}
            start={gpsStart ?? start}
            destination={route ? { lat: route.destination.point[1], lon: route.destination.point[0], label: route.destination.label } : dest?.kind === 'place' ? dest.option : null}
            position={posForMap}
            follow={navigating}
            recentreToken={recentre}
            onMapClick={pickOnMap ? (lat, lon) => { chooseStart({ id: `m:${lat},${lon}`, label: `Map point ${lat.toFixed(4)}, ${lon.toFixed(4)}`, detail: 'Chosen on the map', kind: 'map', lat, lon }); setPickOnMap(false); } : undefined}
          />}
          <div className="map-buttons">
            <button type="button" onClick={() => setRecentre((x) => x + 1)}>⌖ Recentre</button>
            {route && <button type="button" onClick={() => { setResult(null); stopSim(); setNavigating(false); }}>✕ Clear route</button>}
            <Link className="button" to="/map">Piste map</Link>
          </div>
        </div>
      </div>

      <GpsPanel tracking={tracking} fix={fix} age={fixAge} error={gpsError} denied={denied} onStart={startGps} onStop={stopGps} />
      {ambiguous && (
        <div className="notice" role="alert">
          <p><strong>Where are you exactly?</strong> Your position could be on several runs. Choose one:</p>
          <div className="link-row">{ambiguous.map((c) => <button key={c.edge.i} type="button" onClick={() => { setAmbiguous(null); setGpsStart({ anchors: [{ edge: c.edge.i, fraction: c.fraction, accessMetres: 0, point: c.point }], label: `My location (${edgeTitle(c.edge)})`, lat: c.point[1], lon: c.point[0] }); }}>{edgeTitle(c.edge)} · {Math.round(c.distance)} m</button>)}</div>
        </div>
      )}

      {result && 'reason' in result && (
        <div className="notice route-fail" role="alert">
          <p><strong>{result.reason}</strong></p>
          {result.detail.map((d) => <p key={d} className="small">{d}</p>)}
          {result.alternative && <button type="button" onClick={() => { setOverridePrefs(result.alternative!.prefs); calculate(dest, result.alternative!.prefs); }}>{result.alternative.label} for this route only ({fmtDuration(result.alternative.route.seconds)})</button>}
        </div>
      )}

      {route && (
        <div className="nav-actions">
          {!navigating ? (
            <>
              <button type="button" className="button primary big" onClick={() => startNavigation(false)}>▶ Start GPS navigation</button>
              <button type="button" className="button big" onClick={() => startNavigation(true)}>▶ Simulate this route</button>
            </>
          ) : (
            <>
              {sim && <span className="sim-badge" role="status">SIMULATION ACTIVE · not your real position</span>}
              {sim && <button type="button" onClick={() => setSim((x) => (x ? { ...x, running: !x.running } : x))}>{sim.running ? '⏸ Pause' : '▶ Resume'}</button>}
              {sim && <button type="button" onClick={() => { navState.current = newNavState(Date.now()); setSim((x) => (x ? { ...x, elapsed: 0, override: null, running: true } : x)); }}>⟲ Restart</button>}
              {sim && <label className="small">Speed <select value={sim.factor} onChange={(e) => setSim((x) => (x ? { ...x, factor: Number(e.target.value) } : x))}><option value={1}>Real time</option><option value={5}>5×</option><option value={20}>20×</option><option value={60}>60×</option></select></label>}
              {sim && <button type="button" onClick={deviate}>↯ Simulate a wrong turn</button>}
              <button type="button" onClick={() => { setNavigating(false); stopSim(); stopSpeech(); }}>■ Stop navigation</button>
            </>
          )}
        </div>
      )}
      {route && result && 'routes' in result && (
        <RouteView
          route={route} steps={steps} result={result} chosen={chosen} setChosen={setChosen} returnTrip={returnTrip} overridden={!!overridePrefs}
          navInfo={navigating ? navInfo : null}
          onMarkClosed={(osm) => { updateSettings({ manualClosures: [...new Set([...s.manualClosures, osm])] }); }}
          editing={editing}
          onRemove={removeStage}
          onEditText={(key, text) => setRouteEdit((x) => ({ ...x, custom: text == null ? Object.fromEntries(Object.entries(x.custom).filter(([k]) => k !== key)) : { ...x.custom, [key]: text } }))}
          detailed={detailed}
        />
      )}

      {rerouteMsg && <p role="status" className="small">{rerouteMsg}</p>}

      {(route || editing || routeEdit.avoid.length > 0) && dest?.kind === 'place' && !navigating && (
        <RouteEditor
          editing={editing} setEditing={setEditing} detailed={detailed} setDetailed={setDetailed}
          edit={routeEdit} index={index} net={net}
          onAddVia={(o) => applyEdit({ ...routeEdit, via: [...routeEdit.via, o] })}
          onRemoveVia={(i) => applyEdit({ ...routeEdit, via: routeEdit.via.filter((_, k) => k !== i) })}
          onRestore={(osm) => applyEdit({ ...routeEdit, avoid: routeEdit.avoid.filter((x) => x !== osm) })}
          onReset={() => applyEdit(emptyEdit)}
          canSave={!!route} onSave={doSave} saved={!!savedId}
          defaultName={user.savedRoutes?.find((r) => r.id === savedId)?.name ?? ''}
        />
      )}

      <SavedRoutes routes={user.savedRoutes ?? []} onOpen={openSaved} activeId={savedId} />

      <h2>Voice guidance</h2>
      <div className="voice-controls">
        <label className="switch"><input type="checkbox" checked={s.voice.enabled} onChange={(e) => { updateSettings({ voice: { ...s.voice, enabled: e.target.checked } }); if (!e.target.checked) stopSpeech(); }} /> Spoken directions {s.voice.enabled ? '' : '(muted)'}</label>
        <label>Language <select value={s.voice.lang} onChange={(e) => updateSettings({ voice: { ...s.voice, lang: e.target.value as 'en-GB' | 'en-FR' | 'fr-FR', voiceURI: '' } })}><option value="en-FR">English with a French accent</option><option value="en-GB">British English voice, French names</option><option value="fr-FR">Français</option></select></label>
        <label>Voice <select value={s.voice.voiceURI} onChange={(e) => updateSettings({ voice: { ...s.voice, voiceURI: e.target.value } })}><option value="">Default</option>{rankedVoices(s.voice.lang === 'en-GB' ? 'en-GB' : 'fr-FR').filter((v) => voices.some((x) => x.voiceURI === v.voiceURI)).map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}</select></label>
        <VoiceCompare current={s.voice} voices={voices} />
        {s.voice.lang === 'en-GB' && <label className="switch"><input type="checkbox" checked={s.voice.frenchNames} onChange={(e) => updateSettings({ voice: { ...s.voice, frenchNames: e.target.checked } })} /> French pronunciation for lift and piste names</label>}
        {s.voice.lang === 'en-FR' && <p className="muted small">English directions read by a French voice, so lift and piste names sound French. On iPhone and Mac the best French voices are Thomas, Amélie or Audrey (Enhanced/Premium): Settings → Accessibility → Spoken Content → Voices → French to download them.</p>}
        <label>Volume <input type="range" min={0.2} max={1} step={0.1} value={s.voice.volume} onChange={(e) => updateSettings({ voice: { ...s.voice, volume: Number(e.target.value) } })} /></label>
        <label>Speed <input type="range" min={0.7} max={1.3} step={0.1} value={s.voice.rate} onChange={(e) => updateSettings({ voice: { ...s.voice, rate: Number(e.target.value) } })} /></label>
        <div className="link-row">
          <button type="button" className="on" disabled={!speechAvailable()} onClick={() => speak(examplePhrase(s.voice.lang), { ...s.voice, enabled: true })}>🔊 Hear an example</button>
          <button type="button" disabled={!lastPhrase} onClick={() => lastPhrase && speak(lastPhrase, { ...s.voice, enabled: true })}>↺ Repeat last instruction</button>
        </div>
        <p className="muted small">{speechAvailable() ? 'Speech uses your browser’s voices. Volume and voice choice depend on the device; on iPhone the voice plays through your headphones but the website cannot lower or pause your music. Keep the screen on and Safari in front while navigating.' : 'Speech synthesis is not available in this browser.'}</p>
      </div>

      <p className="muted small">Ski network: {String(net?.meta.attribution ?? '© OpenStreetMap contributors (ODbL)')} OSM data as of {net?.meta.sourceTimestamp ? new Date(String(net.meta.sourceTimestamp)).toLocaleDateString('en-GB') : '…'}. Travel times are estimates from mapped distances and typical speeds, plus 2 min per lift for boarding; they are not live queue times.</p>
    </section>
  );
}

function RouteView({ route, steps, result, chosen, setChosen, returnTrip, overridden, navInfo, onMarkClosed, editing, onRemove, onEditText, detailed }: {
  route: Route; steps: Step[]; result: { routes: Route[]; startLabel: string }; chosen: number; setChosen: (i: number) => void; returnTrip: string | null; overridden: boolean; navInfo: ReturnType<typeof navUpdate> | null; onMarkClosed: (osm: string) => void;
  editing: boolean; onRemove: (s: Step) => void; onEditText: (key: string, text: string | null) => void; detailed: boolean;
}) {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const next = navInfo?.nextStep;
  return (
    <div className="route-view">
      <p className={`route-badge ${route.mode}`}>{route.mode === 'planning' ? 'PLANNING ROUTE · assumes normal operation · opening status not checked · not a confirmed navigable route' : 'LIVE ROUTE · every lift and piste confirmed open by a current official source'}</p>
      {overridden && <p className="notice small">You allowed extra difficulties for this route only. Your saved preferences are unchanged.</p>}
      {result.routes.length > 1 && (
        <div className="alt-list" role="group" aria-label="Alternatives">
          {result.routes.map((r, i) => <button key={i} type="button" className={i === chosen ? 'on' : ''} onClick={() => setChosen(i)}>{r.destination.label} · {fmtDuration(r.seconds)}</button>)}
        </div>
      )}
      {navInfo && next && (
        <div className="next-instruction" role="status" aria-live="polite">
          <div className="big-distance">{navInfo.toNext > 0 ? fmtDistance(navInfo.toNext) : 'Now'}</div>
          <div>{next.text}</div>
          <div className="muted small">Remaining {fmtDistance(navInfo.remainingMetres)} · about {fmtDuration(remainingSeconds(steps, navInfo.progress))}{!navInfo.reliable ? ' · GPS imprecise: turn directions withheld' : ''}{navInfo.offRoute > 40 ? ` · ${Math.round(navInfo.offRoute)} m from route` : ''}</div>
        </div>
      )}
      {navInfo?.arrived && <p className="notice">You have arrived at {route.destination.label}.</p>}
      <h2>{route.destination.label}</h2>
      <p><strong>{fmtDuration(route.seconds)}</strong> · {fmtDistance(route.metres)} · {route.legs.filter((l) => l.edge.kind === 'lift').length} lifts · difficulties {route.difficulties.join(', ') || 'none'}{route.usesDerivedLinks ? ` · ${route.usesDerivedLinks} station links derived from mapped positions` : ''}</p>
      {route.destination.facility?.oh && <p className="small">Opening hours in OpenStreetMap: {route.destination.facility.oh} (not checked for today).</p>}
      {returnTrip && <p className="small">{returnTrip}</p>}
      <ol className="steps">
        {steps.map((st, i) => (
          <li key={i} className={`step ${st.kind} ${st.difficulty ?? ''} ${navInfo && navInfo.stepIndex === i ? 'current' : ''}`}>
            <span className={`step-icon ${st.kind} ${st.difficulty ?? ''}`} aria-hidden="true">{st.kind === 'lift' ? '🚡' : st.kind === 'piste' || st.kind === 'ski' ? '⛷' : st.kind === 'arrive' ? '🏁' : st.kind === 'start' ? '●' : '🚶'}</span>
            <div className="step-body">
              {editingKey && editingKey === st.key ? (
                <div className="step-edit">
                  <textarea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Instruction wording" />
                  <div className="link-row">
                    <button type="button" className="on" onClick={() => { onEditText(st.key!, draft.trim() || null); setEditingKey(null); }}>Save wording</button>
                    <button type="button" onClick={() => { onEditText(st.key!, null); setEditingKey(null); }}>Restore original</button>
                    <button type="button" onClick={() => setEditingKey(null)}>Cancel</button>
                  </div>
                </div>
              ) : <div>{st.text}{st.custom && <span className="muted small"> (your wording)</span>}</div>}
              {editing && !detailed && st.key && (st.kind === 'lift' || st.kind === 'ski') && editingKey !== st.key && (
                <div className="link-row step-tools">
                  <button type="button" onClick={() => { setEditingKey(st.key!); setDraft(st.text); }}>✎ Edit wording</button>
                  {(st.edges?.length ?? 0) > 0 && <button type="button" className="danger" onClick={() => onRemove(st)}>✕ Remove this stage</button>}
                </div>
              )}
              <div className="muted small">
                {(st.kind === 'piste' || st.kind === 'ski') && st.difficulty && <span className={`diff-chip ${st.difficulty}`}>{st.difficulty}</span>}
                {st.metres > 0 && ` ${fmtDistance(st.metres)}`}
                {st.seconds > 0 && ` · ~${fmtDuration(st.seconds)}`}
                {st.kind === 'lift' && st.rise > 0 && ` · up ${Math.round(st.rise)} m`}
                {(st.kind === 'piste' || st.kind === 'ski') && st.drop > 0 && ` · down ${Math.round(st.drop)} m`}
                {st.junctionWith.length > 0 && ` · junction: ${st.junctionWith.slice(0, 3).join(', ')}`}
                {st.kind === 'lift' && ' · closing time: not in source data'}
                {st.derived && ' · derived link'}
                {st.osm.length > 0 && st.kind !== 'ski' && <> · <a href={`https://www.openstreetmap.org/${st.osm[0]}`} target="_blank" rel="noreferrer">source</a></>}
                {st.kind === 'lift' && st.osm.length > 0 && <> · <button type="button" className="link-button" onClick={() => st.osm.forEach(onMarkClosed)}>I know this is closed</button></>}
              </div>
            </div>
          </li>
        ))}
      </ol>
      <p className="muted small">Turn directions are derived from the mapped shape of the pistes and lifts. Always follow piste signs, closures and ski patrol instructions.</p>
    </div>
  );
}

function GpsPanel({ tracking, fix, age, error, denied, onStart, onStop }: { tracking: boolean; fix: GeolocationPosition | null; age: number | null; error: string; denied: boolean; onStart: () => void; onStop: () => void }) {
  return (
    <details className="gps-panel" open={tracking || denied}>
      <summary>GPS {tracking ? (fix ? `· ±${Math.round(fix.coords.accuracy)} m` : '· waiting for a fix') : '· off'}</summary>
      <div className="link-row">
        <button type="button" onClick={tracking ? onStop : onStart}>{tracking ? 'Stop tracking' : denied ? 'Ask for location again' : 'Start tracking'}</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {denied && <p className="small">If no permission prompt appears, your browser has blocked location for this site. iPhone: Settings → Privacy &amp; Security → Location Services → Safari Websites → While Using the App, then in Safari tap “aA” → Website Settings → Location → Allow. Mac Safari: Safari → Settings → Websites → Location. Chrome: the lock icon in the address bar → Location → Allow. Then press Ask for location again. You can also choose a starting point by name.</p>}
      {fix && (
        <dl className="gps-facts">
          <dt>Latitude</dt><dd>{fix.coords.latitude.toFixed(6)}</dd>
          <dt>Longitude</dt><dd>{fix.coords.longitude.toFixed(6)}</dd>
          <dt>Accuracy</dt><dd>±{Math.round(fix.coords.accuracy)} m{fix.coords.accuracy > 30 ? ' (too imprecise for turn instructions)' : ''}</dd>
          <dt>Fix age</dt><dd>{age} s{(age ?? 0) > 15 ? ' (stale)' : ''}</dd>
          <dt>Direction</dt><dd>{fix.coords.heading != null && Number.isFinite(fix.coords.heading) ? `${Math.round(fix.coords.heading)}°` : 'not available'}</dd>
          <dt>Speed</dt><dd>{fix.coords.speed != null && Number.isFinite(fix.coords.speed) ? `${(fix.coords.speed * 3.6).toFixed(0)} km/h` : 'not available'}</dd>
          {fix.coords.altitude != null && <><dt>Altitude</dt><dd>{Math.round(fix.coords.altitude)} m (GPS)</dd></>}
        </dl>
      )}
      <p className="muted small">Uses your device’s own positioning (GPS, Wi-Fi and mobile network). Tracking runs only while this page is open and is never uploaded.</p>
    </details>
  );
}

function useVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => listVoices());
  useEffect(() => {
    if (!speechAvailable()) return;
    const h = () => setVoices(listVoices());
    window.speechSynthesis.addEventListener('voiceschanged', h);
    // Safari sometimes fills the list without firing voiceschanged after mount: poll briefly as a fallback.
    let n = 0;
    const timer = window.setInterval(() => { h(); if (++n > 10 || window.speechSynthesis.getVoices().length) window.clearInterval(timer); }, 300);
    return () => { window.clearInterval(timer); window.speechSynthesis.removeEventListener('voiceschanged', h); };
  }, []);
  return voices;
}

function RouteEditor({ editing, setEditing, detailed, setDetailed, edit, index, net, onAddVia, onRemoveVia, onRestore, onReset, canSave, onSave, saved, defaultName }: {
  editing: boolean; setEditing: (b: boolean) => void; detailed: boolean; setDetailed: (b: boolean) => void;
  edit: { avoid: string[]; via: LocationOption[]; custom: Record<string, string> }; index: LocationOption[]; net: Network | null;
  onAddVia: (o: LocationOption) => void; onRemoveVia: (i: number) => void; onRestore: (osm: string) => void; onReset: () => void;
  canSave: boolean; onSave: (name: string) => void; saved: boolean; defaultName: string;
}) {
  const [name, setName] = useState(defaultName);
  useEffect(() => setName(defaultName), [defaultName]);
  const [justSaved, setJustSaved] = useState(false);
  const label = (osm: string) => {
    const e = net?.edges.find((x) => x.osm === osm);
    return e ? edgeTitle(e) : osm;
  };
  const removed = [...new Map(edit.avoid.map((o) => [label(o), o])).entries()];
  return (
    <div className="route-editor">
      <div className="link-row">
        <button type="button" className={editing ? 'on' : ''} aria-pressed={editing} onClick={() => { setEditing(!editing); if (!editing) setDetailed(false); }}>✎ {editing ? 'Done editing' : 'Edit route'}</button>
        <button type="button" className={detailed ? 'on' : ''} aria-pressed={detailed} onClick={() => setDetailed(!detailed)}>{detailed ? 'Show simple steps' : 'Show every junction'}</button>
      </div>
      {editing && (
        <>
          <p className="small muted">Remove a stage and PNS recalculates a route that avoids that lift or those pistes. Add stops to force the route through a lift, village or restaurant. Edited wording is shown and spoken exactly as you write it.</p>
          {removed.length > 0 && (
            <div className="small">
              <strong>Removed stages:</strong>
              <ul className="plain-list">{removed.map(([l, o]) => <li key={o}>{l} <button type="button" className="link-button" onClick={() => onRestore(o)}>put back</button></li>)}</ul>
            </div>
          )}
          {edit.via.length > 0 && (
            <div className="small">
              <strong>Stops on the way:</strong>
              <ol>{edit.via.map((v, i) => <li key={`${v.id}-${i}`}>{v.label} <button type="button" className="link-button" onClick={() => onRemoveVia(i)}>remove</button></li>)}</ol>
            </div>
          )}
          <LocationPicker label="Add a stop on the way" value={null} index={index} onChange={(o) => o && onAddVia(o)} placeholder="A lift, piste, village or restaurant to pass through" />
          {(removed.length > 0 || edit.via.length > 0 || Object.keys(edit.custom).length > 0) && <button type="button" onClick={onReset}>Undo all edits</button>}
        </>
      )}
      <div className="save-row">
        <input type="search" value={name} onChange={(e) => setName(e.target.value)} placeholder="Route name, e.g. Hotel to Eagle Nest" aria-label="Route name" />
        <button type="button" className="button primary" disabled={!canSave} onClick={() => { onSave(name); setJustSaved(true); window.setTimeout(() => setJustSaved(false), 2500); }}>💾 {saved ? 'Update saved route' : 'Save route'}</button>
      </div>
      {justSaved && <p role="status" className="small">Saved on this device.</p>}
    </div>
  );
}

function SavedRoutes({ routes, onOpen, activeId }: { routes: SavedRoute[]; onOpen: (r: SavedRoute) => void; activeId: string | null }) {
  if (!routes.length) return null;
  return (
    <section className="saved-routes">
      <h2>My saved routes</h2>
      <ul className="plain-list">
        {routes.map((r) => (
          <li key={r.id} className={`saved-route${r.id === activeId ? ' on' : ''}`}>
            <div>
              <strong>{r.name}</strong>
              <div className="muted small">{r.start.label} → {r.destination.label} · {fmtDuration(r.summary.seconds)} · {fmtDistance(r.summary.metres)}{r.summary.lifts.length ? ` · ${r.summary.lifts.join(', ')}` : ''}{r.avoid.length ? ` · ${r.avoid.length} stage(s) removed` : ''}{r.via.length ? ` · ${r.via.length} stop(s)` : ''}</div>
            </div>
            <div className="link-row">
              <button type="button" className="on" onClick={() => onOpen(r)}>Open</button>
              <button type="button" className="danger" onClick={() => { if (window.confirm(`Delete saved route "${r.name}"?`)) deleteSavedRoute(r.id); }}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
      <p className="muted small">Saved routes are kept in this browser and recalculated from the current ski map when opened. Include them in Settings → Export backup to move them to another device.</p>
    </section>
  );
}

/** Play the same sample with each available voice so the user can pick by ear. */
function VoiceCompare({ current, voices }: { current: import('../state/userData').VoiceSettings; voices: SpeechSynthesisVoice[] }) {
  const options = useMemo(() => {
    void voices;
    const fr = rankedVoices('fr-FR').filter((v) => voiceScore(v, 'fr-FR') > 0).slice(0, 6).map((v) => ({ style: 'en-FR' as const, v, label: `${v.name}: English with a French accent` }));
    const en = rankedVoices('en-GB').filter((v) => voiceScore(v, 'en-GB') > 0).slice(0, 3).map((v) => ({ style: 'en-GB' as const, v, label: `${v.name}: British English, names in French` }));
    return [...fr, ...en];
  }, [voices]);
  if (!options.length) return null;
  return (
    <details className="voice-compare" open>
      <summary>Compare voices</summary>
      <p className="muted small">Each plays the same instruction. Best-sounding voices are listed first; robotic novelty voices are left out.</p>
      <ul className="plain-list">
        {options.map((o) => {
          const active = current.lang === o.style && (current.voiceURI === o.v.voiceURI || (!current.voiceURI && rankedVoices(o.style === 'en-GB' ? 'en-GB' : 'fr-FR')[0]?.voiceURI === o.v.voiceURI));
          return (
            <li key={`${o.style}:${o.v.voiceURI}`} className={`saved-route${active ? ' on' : ''}`}>
              <span>{o.label}{active ? ' (in use)' : ''}</span>
              <span className="link-row">
                <button type="button" onClick={() => speak(examplePhrase(o.style), { ...current, enabled: true, lang: o.style, frenchNames: true }, undefined, o.v.voiceURI)}>▶ Play</button>
                <button type="button" className="on" onClick={() => updateSettings({ voice: { ...current, lang: o.style, voiceURI: o.v.voiceURI, frenchNames: true } })}>Use this</button>
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
