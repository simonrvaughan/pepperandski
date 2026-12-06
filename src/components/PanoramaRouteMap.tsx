import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Route } from '../services/skiNetwork';
import { panorama } from '../services/panorama';
import { readPrivateMap } from '../services/privateMap';

/**
 * The route drawn on the official panorama piste map. The artwork is the copy the user loaded on
 * this device (IndexedDB); it is never fetched from our server. Positions come from a thin-plate
 * spline through lift-station control points, so everything drawn here is approximate.
 */
interface Props {
  route: Route | null;
  progress?: number;
  start: { lat: number; lon: number; label: string } | null;
  destination: { lat: number; lon: number; label: string } | null;
  position: { lat: number; lon: number; simulated?: boolean } | null;
  follow?: boolean;
}
const DIFF: Record<string, string> = { green: '#1e9e4a', blue: '#1f6fd1', red: '#d62d20', black: '#111111' };

export default function PanoramaRouteMap({ route, progress = 0, start, destination, position, follow }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const [img, setImg] = useState<{ url: string; w: number; h: number } | null>(null);
  const [state, setState] = useState<'loading' | 'missing' | 'ready' | 'error'>('loading');
  const [outside, setOutside] = useState(false);
  const layers = useRef<{ route?: L.LayerGroup; marks?: L.LayerGroup; pos?: L.LayerGroup }>({});

  useEffect(() => {
    let url = '';
    let cancelled = false;
    readPrivateMap().then(async (blob) => {
      if (cancelled) return;
      if (!blob) { setState('missing'); return; }
      url = URL.createObjectURL(blob);
      const im = new Image();
      im.src = url;
      await im.decode();
      if (cancelled) return;
      setImg({ url, w: im.width, h: im.height });
      setState('ready');
    }).catch(() => { if (!cancelled) setState('error'); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, []);

  // image pixel (calibration scale) -> Leaflet CRS.Simple latlng
  const toLL = (lat: number, lon: number) => {
    const p = panorama.toImage(lat, lon);
    return { ll: L.latLng(-p.y, p.x), inside: p.inside };
  };

  useEffect(() => {
    if (!img || !box.current || map.current) return;
    const W = panorama.width, H = panorama.height;
    const m = L.map(box.current, { crs: L.CRS.Simple, minZoom: -4, maxZoom: 1.5, zoomSnap: 0.25, attributionControl: true });
    const bounds = L.latLngBounds([-H, 0], [0, W]);
    L.imageOverlay(img.url, bounds).addTo(m);
    m.attributionControl.setPrefix(false).addAttribution('Official map loaded privately on this device. Route positions approximate.');
    m.setMaxBounds(bounds.pad(0.1));
    m.fitBounds(bounds);
    map.current = m;
    return () => { m.remove(); map.current = null; layers.current = {}; };
  }, [img]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layers.current.route?.remove();
    if (!route) { setOutside(false); return; }
    const g = L.layerGroup();
    let out = false;
    for (const l of route.legs) {
      const pts = l.geometry.map(([lon, lat]) => { const r = toLL(lat, lon); if (!r.inside) out = true; return r.ll; });
      const colour = l.edge.kind === 'lift' ? '#111' : l.edge.kind === 'piste' ? DIFF[l.edge.difficulty ?? ''] ?? '#555' : '#555';
      L.polyline(pts, { color: '#ffffff', weight: 12, opacity: 0.9 }).addTo(g);
      L.polyline(pts, { color: '#ff00aa', weight: 7, opacity: 0.85 }).addTo(g);
      L.polyline(pts, { color: colour, weight: 3, opacity: 1, dashArray: l.edge.kind === 'lift' ? '8 6' : undefined }).addTo(g);
    }
    setOutside(out);
    g.addTo(m);
    layers.current.route = g;
    const b = L.latLngBounds(route.geometry.map(([lon, lat]) => toLL(lat, lon).ll));
    if (b.isValid()) m.fitBounds(b, { padding: [30, 30] });
  }, [route, img]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current;
    if (!m || !route || progress <= 0) return;
    const done: L.LatLng[] = [];
    let acc = 0;
    const gm = route.geometry;
    for (let i = 0; i < gm.length; i++) {
      if (i > 0) acc += L.latLng(gm[i - 1][1], gm[i - 1][0]).distanceTo(L.latLng(gm[i][1], gm[i][0]));
      if (acc > progress) break;
      done.push(toLL(gm[i][1], gm[i][0]).ll);
    }
    const line = L.polyline(done, { color: '#8a8a8a', weight: 7, opacity: 0.9 });
    if (done.length > 1) line.addTo(m);
    return () => { line.remove(); };
  }, [route, progress, img]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layers.current.marks?.remove();
    const g = L.layerGroup();
    const pin = (glyph: string, colour: string) => L.divIcon({ className: 'geo-pin', html: `<span style="background:${colour}">${glyph}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] });
    if (start) L.marker(toLL(start.lat, start.lon).ll, { icon: pin('S', '#12355b') }).bindTooltip(`Start: ${start.label}`).addTo(g);
    if (destination) L.marker(toLL(destination.lat, destination.lon).ll, { icon: pin('★', '#c0392b') }).bindTooltip(`Destination: ${destination.label}`).addTo(g);
    g.addTo(m);
    layers.current.marks = g;
  }, [start, destination, img]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layers.current.pos?.remove();
    if (!position) return;
    const g = L.layerGroup();
    const ll = toLL(position.lat, position.lon).ll;
    L.marker(ll, { icon: L.divIcon({ html: `<div class="pos-dot${position.simulated ? ' sim' : ''}"></div>`, className: 'pos-icon', iconSize: [26, 26], iconAnchor: [13, 13] }), interactive: false }).addTo(g);
    g.addTo(m);
    layers.current.pos = g;
    if (follow) m.panTo(ll);
  }, [position, follow, img]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state === 'missing') return (
    <div className="geo-map panorama-empty">
      <p><strong>Load the official piste map first.</strong></p>
      <p className="muted small">For copyright reasons the official map isn't published on this site. Load your own copy once on the <Link to="/map">Piste map</Link> page; it stays on this device, and your route will be drawn on it here.</p>
    </div>
  );
  if (state === 'error') return <div className="geo-map panorama-empty"><p>Couldn't open the map saved on this device. Load it again on the <Link to="/map">Piste map</Link> page.</p></div>;
  return (
    <>
      <div ref={box} className="geo-map panorama-map" role="img" aria-label="Official piste map with your route drawn on it (approximate)" />
      <p className="muted small">The official map isn't drawn to scale, so the route and your dot here are approximate. Switch to the geographic map for exact GPS.{outside ? ' Part of this route is outside the area lined up on the official map and may be drawn badly.' : ''}</p>
    </>
  );
}
