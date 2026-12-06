/* PepperandSki service worker: offline app shell, ski network, and last-known data.
 * - App shell and built assets: cache, refreshed in the background.
 * - /data/ski-network.json: network first, cached copy offline (offline route planning).
 * - /api/*: network first; offline, the last cached response is returned with an
 *   "X-PNS-Cached" header so the page can mark it as old. Live status is never invented.
 * - Map tiles: cache-as-you-browse only (no bulk prefetching, per OSM tile policy), capped.
 * The private piste-map image is stored by the page in IndexedDB, not here.
 */
const VERSION = 'pns-v2';
const SHELL = `${VERSION}-shell`;
const DATA = `${VERSION}-data`;
const TILES = `${VERSION}-tiles`;
const MAX_TILES = 1500;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icons/favicon.svg', '/icons/icon-192.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

async function networkFirst(req, cacheName, markCached) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req);
    if (!hit) throw err;
    if (!markCached) return hit;
    const headers = new Headers(hit.headers);
    headers.set('X-PNS-Cached', '1');
    return new Response(await hit.blob(), { status: hit.status, headers });
  }
}
async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const fresh = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || fresh;
}
async function tile(req) {
  const cache = await caches.open(TILES);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    cache.put(req, res.clone());
    cache.keys().then((keys) => { if (keys.length > MAX_TILES) keys.slice(0, keys.length - MAX_TILES).forEach((k) => cache.delete(k)); });
  }
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/tile\.openstreetmap\.org|tile\.opentopomap\.org/.test(url.hostname)) { e.respondWith(tile(req)); return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) { e.respondWith(networkFirst(req, DATA, true)); return; }
  if (url.pathname.startsWith('/data/')) { e.respondWith(networkFirst(req, DATA, false)); return; }
  if (req.mode === 'navigate') { e.respondWith(networkFirst(new Request('/'), SHELL, false).catch(() => caches.match('/'))); return; }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) { e.respondWith(staleWhileRevalidate(req, SHELL)); return; }
});
