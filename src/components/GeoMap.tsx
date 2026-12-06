import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { LngLat, Network, Route } from '../services/skiNetwork';
import { edgeTitle } from '../services/skiNetwork';

/**
 * Geographically accurate live navigation map (Leaflet). Base map: OpenStreetMap or
 * OpenTopoMap raster tiles. The ski network is drawn from our own imported OSM data
 * (pistes coloured by difficulty, lifts as dark lines), so the route always lies on
 * the same geometry it was calculated from.
 */
export interface GeoMapProps {
  network: Network | null;
  route: Route | null;
  /** metres along route.geometry already travelled */
  progress?: number;
  start: { lat: number; lon: number; label: string } | null;
  destination: { lat: number; lon: number; label: string } | null;
  position: { lat: number; lon: number; accuracy: number; heading?: number | null; simulated?: boolean } | null;
  onMapClick?: (lat: number, lon: number) => void;
  recentreToken?: number;
  follow?: boolean;
}

const DIFF_COLOUR: Record<string, string> = { green: '#1e9e4a', blue: '#1f6fd1', red: '#d62d20', black: '#111111' };
const BASE = {
  osm: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 19 },
  topo: { url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', attribution: 'Map: © <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA), data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM', maxZoom: 17 },
};

export default function GeoMap({ network, route, progress = 0, start, destination, position, onMapClick, recentreToken, follow }: GeoMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<{ net?: L.LayerGroup; route?: L.LayerGroup; marks?: L.LayerGroup; pos?: L.LayerGroup }>({});
  const clickRef = useRef(onMapClick);
  clickRef.current = onMapClick;

  useEffect(() => {
    if (!box.current || map.current) return;
    const m = L.map(box.current, { center: [45.33, 6.58], zoom: 12, zoomControl: true, attributionControl: true, preferCanvas: true });
    // Default "Piste map" look: relief map tinted snowy white/blue, with our pistes and lifts on top.
    const piste = L.tileLayer(BASE.topo.url, { ...BASE.topo, subdomains: 'abc', className: 'snow-tiles' }).addTo(m);
    const osm = L.tileLayer(BASE.osm.url, BASE.osm);
    const topo = L.tileLayer(BASE.topo.url, { ...BASE.topo, subdomains: 'abc' });
    const snowmap = L.tileLayer('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', { maxZoom: 18, opacity: 0.9, attribution: 'Pistes: <a href="https://www.opensnowmap.org">OpenSnowMap</a> (CC-BY-SA)' });
    L.control.layers({ 'Piste map': piste, 'Street map': osm, 'Topographic': topo }, { 'OpenSnowMap piste names': snowmap }, { position: 'topright' }).addTo(m);
    const zoomClass = () => { box.current?.classList.toggle('z-labels', m.getZoom() >= 14); box.current?.classList.toggle('z-lifts', m.getZoom() >= 13); };
    m.on('zoomend', zoomClass);
    zoomClass();
    m.attributionControl.addAttribution('Ski network © OpenStreetMap contributors (ODbL)');
    m.on('click', (e: L.LeafletMouseEvent) => clickRef.current?.(e.latlng.lat, e.latlng.lng));
    map.current = m;
    return () => { m.remove(); map.current = null; layers.current = {}; };
  }, []);

  // ski network
  useEffect(() => {
    const m = map.current;
    if (!m || !network) return;
    layers.current.net?.remove();
    const g = L.layerGroup();
    const renderer = L.canvas({ padding: 0.5 });
    const labelled: { name: string; lat: number; lon: number }[] = [];
    const pistes = network.edges.filter((e) => e.kind === 'piste' || e.kind === 'connection');
    const lifts = network.edges.filter((e) => e.kind === 'lift');
    // pistes first, lifts drawn on top like a printed piste map
    for (const e of [...pistes, ...lifts]) {
      const latlngs = e.geometry.map(([lon, lat]) => [lat, lon] as [number, number]);
      if (e.kind === 'lift') {
        L.polyline(latlngs, { renderer, color: '#ffffff', weight: 5, opacity: 0.8, interactive: false }).addTo(g);
        L.polyline(latlngs, { renderer, color: '#141414', weight: 2.5, opacity: 0.95 }).bindTooltip(edgeTitle(e), { sticky: true }).addTo(g);
        for (const end of [latlngs[0], latlngs[latlngs.length - 1]]) L.circleMarker(end, { renderer, radius: 3.5, color: '#141414', weight: 1.5, fillColor: '#ffffff', fillOpacity: 1, interactive: false }).addTo(g);
      } else {
        const colour = e.kind === 'connection' ? '#7a7a7a' : DIFF_COLOUR[e.difficulty ?? ''] ?? '#888';
        L.polyline(latlngs, { renderer, color: colour, weight: 3.5, opacity: 0.9, dashArray: e.kind === 'connection' ? '2 5' : undefined }).bindTooltip(edgeTitle(e), { sticky: true }).addTo(g);
      }
      // name labels (one per name per ~600 m), shown when zoomed in
      if (!e.name || e.metres < 150) continue;
      const mid = e.geometry[Math.floor(e.geometry.length / 2)];
      if (labelled.some((x) => x.name === e.name && L.latLng(x.lat, x.lon).distanceTo(L.latLng(mid[1], mid[0])) < 600)) continue;
      labelled.push({ name: e.name, lat: mid[1], lon: mid[0] });
      const cls = e.kind === 'lift' ? 'lift' : e.difficulty ?? 'other';
      L.marker([mid[1], mid[0]], { interactive: false, keyboard: false, icon: L.divIcon({ className: `net-label ${cls}`, html: `<span>${escapeHtml(e.name)}</span>`, iconSize: [0, 0] }) }).addTo(g);
    }
    g.addTo(m);
    layers.current.net = g;
  }, [network]);

  // route
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layers.current.route?.remove();
    if (!route) return;
    const g = L.layerGroup();
    if (route.startAccess) L.polyline([[route.startAccess.from[1], route.startAccess.from[0]], [route.startAccess.to[1], route.startAccess.to[0]]], { color: '#555', weight: 4, dashArray: '2 8' }).addTo(g);
    for (const l of route.legs) {
      const latlngs = l.geometry.map(([lon, lat]) => [lat, lon] as [number, number]);
      const colour = l.edge.kind === 'lift' ? '#111' : l.edge.kind === 'piste' ? DIFF_COLOUR[l.edge.difficulty ?? ''] : '#555';
      L.polyline(latlngs, { color: '#ffffff', weight: 11, opacity: 0.9 }).addTo(g);
      L.polyline(latlngs, { color: colour, weight: 6, opacity: 1, dashArray: l.edge.kind === 'lift' ? '10 6' : l.edge.kind === 'link' ? '2 6' : undefined })
        .bindTooltip(edgeTitle(l.edge), { sticky: true })
        .addTo(g);
    }
    if (route.endAccess) L.polyline([[route.endAccess.from[1], route.endAccess.from[0]], [route.endAccess.to[1], route.endAccess.to[0]]], { color: '#555', weight: 4, dashArray: '2 8' }).addTo(g);
    g.addTo(m);
    layers.current.route = g;
    const b = L.latLngBounds(route.geometry.map(([lon, lat]) => [lat, lon] as [number, number]));
    if (b.isValid()) m.fitBounds(b, { padding: [30, 30], maxZoom: 16 });
  }, [route]);

  // travelled part of the route
  useEffect(() => {
    const m = map.current;
    if (!m || !route) return;
    const done = travelled(route.geometry, progress);
    const line = L.polyline(done.map(([lon, lat]) => [lat, lon] as [number, number]), { color: '#8a8a8a', weight: 6, opacity: 0.85 });
    if (done.length > 1) line.addTo(m);
    return () => { line.remove(); };
  }, [route, progress]);

  // start / destination markers
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layers.current.marks?.remove();
    const g = L.layerGroup();
    if (start) L.marker([start.lat, start.lon], { icon: pin('S', '#12355b') }).bindTooltip(`Start: ${start.label}`).addTo(g);
    if (destination) L.marker([destination.lat, destination.lon], { icon: pin('★', '#c0392b') }).bindTooltip(`Destination: ${destination.label}`).addTo(g);
    g.addTo(m);
    layers.current.marks = g;
    if (!route && (start || destination)) {
      const pts = [start, destination].filter(Boolean).map((p) => [p!.lat, p!.lon] as [number, number]);
      if (pts.length === 1) m.setView(pts[0], Math.max(m.getZoom(), 14));
      else m.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 15 });
    }
  }, [start, destination, route]);

  // current position with accuracy and direction of travel
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layers.current.pos?.remove();
    if (!position) return;
    const g = L.layerGroup();
    L.circle([position.lat, position.lon], { radius: position.accuracy, color: '#2979ff', weight: 1, fillOpacity: 0.12 }).addTo(g);
    const heading = position.heading != null && Number.isFinite(position.heading) ? position.heading : null;
    const html = `<div class="pos-dot${position.simulated ? ' sim' : ''}">${heading != null ? `<div class="pos-arrow" style="transform: rotate(${heading}deg)"></div>` : ''}</div>`;
    L.marker([position.lat, position.lon], { icon: L.divIcon({ html, className: 'pos-icon', iconSize: [26, 26], iconAnchor: [13, 13] }), interactive: false }).addTo(g);
    g.addTo(m);
    layers.current.pos = g;
    if (follow) m.panTo([position.lat, position.lon], { animate: true });
  }, [position, follow]);

  useEffect(() => {
    const m = map.current;
    if (!m || !recentreToken) return;
    if (position) m.setView([position.lat, position.lon], Math.max(m.getZoom(), 15));
    else if (route) m.fitBounds(L.latLngBounds(route.geometry.map(([lon, lat]) => [lat, lon] as [number, number])), { padding: [30, 30] });
    else if (start) m.setView([start.lat, start.lon], 15);
  }, [recentreToken]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={box} className="geo-map" role="application" aria-label="Geographic ski map. Tap to choose a starting point when map selection is on." />;
}

function escapeHtml(t: string) {
  return t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function pin(glyph: string, colour: string) {
  return L.divIcon({ className: 'geo-pin', html: `<span style="background:${colour}">${glyph}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] });
}

function travelled(g: LngLat[], metres: number): LngLat[] {
  if (metres <= 0 || g.length < 2) return [];
  const out: LngLat[] = [g[0]];
  let acc = 0;
  for (let i = 1; i < g.length; i++) {
    const d = L.latLng(g[i - 1][1], g[i - 1][0]).distanceTo(L.latLng(g[i][1], g[i][0]));
    if (acc + d >= metres) {
      const t = d ? (metres - acc) / d : 0;
      out.push([g[i - 1][0] + (g[i][0] - g[i - 1][0]) * t, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * t]);
      return out;
    }
    out.push(g[i]);
    acc += d;
  }
  return out;
}
