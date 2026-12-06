import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PisteMapViewer, { type MapMarker } from '../components/PisteMapViewer';
import RestaurantPanel from '../components/RestaurantPanel';
import { displayName, getRestaurant, pisteMap, places, restaurants } from '../data';
import { setMapPosition, useUserData } from '../state/userData';
import { readPrivateMap, savePrivateMap, removePrivateMap } from '../services/privateMap';
import type { MapPosition } from '../types';

const FUTURE_LAYERS = [
  ['Route overlay', 'on the Navigate page (Official piste map)'],
  ['Lift status', 'no official feed yet'],
  ['Piste closures', 'no official feed yet'],
  ['Webcams', 'Phase 2'],
  ['Weather points', 'Phase 2'],
] as const;

export default function PisteMapPage() {
  const data = useUserData();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('r');
  const [focusId, setFocusId] = useState<string | null>(selectedId);
  const [showRestaurants, setShowRestaurants] = useState(true);
  const [showPlaces, setShowPlaces] = useState(true);
  const [showLabels, setShowLabels] = useState(false);
  const [placingId, setPlacingId] = useState<string | null>(null);
  const admin = data.settings.adminMode;
  const [localMap, setLocalMap] = useState<typeof pisteMap | null>(null);
  const [mapError, setMapError] = useState('');
  const config = localMap ?? pisteMap;
  useEffect(() => () => { if (localMap?.image) URL.revokeObjectURL(localMap.image); }, [localMap]);
  const operation = useRef(0);
  const [busy, setBusy] = useState(true);
  const [saved, setSaved] = useState(false);
  const loadMap = async (file: Blob, persist: boolean, token: number) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      if (operation.current !== token) { URL.revokeObjectURL(url); return; }
      if (Math.abs(image.width / image.height - 6000 / 3147) > 0.005) throw new Error('Use the original map (6000 × 3147 or matching aspect ratio).');
      setLocalMap({ ...pisteMap, image: url, width: image.width, height: image.height });
    } catch (error) {
      URL.revokeObjectURL(url);
      if (operation.current === token) setMapError(error instanceof Error ? error.message : 'Unable to read map.');
      return;
    }
    if (persist) {
      try { await savePrivateMap(file); if (operation.current === token) setSaved(true); }
      catch { if (operation.current === token) { setSaved(false); setMapError('Map loaded, but browser storage failed. Select it again next time.'); } }
    } else if (operation.current === token) setSaved(true);
  };
  useEffect(() => {
    const token = ++operation.current;
    void (async () => {
      try { const file = await readPrivateMap(); if (file && operation.current === token) await loadMap(file, false, token); }
      catch { if (operation.current === token) setMapError('Browser storage unavailable. You can still select a map.'); }
      finally { if (operation.current === token) setBusy(false); }
    })();
    return () => { operation.current++; };
  }, []);
  const chooseMap = async (file: File) => {
    const token = ++operation.current;
    setBusy(true); setMapError('');
    try { await loadMap(file, true, token); }
    finally { if (operation.current === token) setBusy(false); }
  };
  const forgetMap = async () => {
    setBusy(true); setMapError('');
    try { await removePrivateMap(); setLocalMap(null); setSaved(false); setPlacingId(null); }
    catch { setMapError('Could not remove saved map. Try again or clear site storage.'); }
    finally { setBusy(false); }
  };

  const posOf = (id: string, fallback: MapPosition | null) => data.mapPositions[id] ?? fallback;

  const markers = useMemo(() => {
    const out: MapMarker[] = [];
    if (showRestaurants)
      for (const r of restaurants) {
        const pos = posOf(r.id, r.mapPosition);
        if (!pos) continue;
        const mine = data.restaurants[r.id] ?? {};
        out.push({
          id: r.id,
          kind: 'restaurant',
          label: r.nickname ? `${r.nickname} (${r.name})` : r.name,
          glyph: String(r.number),
          pos,
          visited: mine.visited,
          favourite: mine.favourite,
        });
      }
    if (showPlaces)
      for (const p of places) {
        const pos = posOf(p.id, p.mapPosition);
        if (!pos) continue;
        out.push({ id: p.id, kind: p.kind, label: p.name, glyph: p.kind === 'hotel' ? '🏨' : 'C', pos });
      }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, showRestaurants, showPlaces]);

  const select = (id: string | null) => {
    if (id && !getRestaurant(id)) {
      // hotel / start point: nothing to open yet
      setParams({}, { replace: true });
      return;
    }
    setParams(id ? { r: id } : {}, { replace: true });
  };

  const focus = (id: string) => {
    select(id);
    setFocusId(null);
    requestAnimationFrame(() => setFocusId(id));
  };

  const onPlace = (id: string, pos: MapPosition) => {
    setMapPosition(id, pos);
    setPlacingId(null);
  };

  const selected = getRestaurant(selectedId ?? undefined);
  const unplaced = [...restaurants, ...places].filter((x) => !posOf(x.id, x.mapPosition));

  return (
    <section className="map-page">
      <h1>Piste map</h1>
      <div className="map-switch" role="group" aria-label="Map type">
        <span className="button on" aria-current="page">Traditional piste map</span>
        <Link className="button" to="/navigate">Live GPS navigation map</Link>
      </div>
      <div className="quick-row" role="group" aria-label="Quick navigation">
        <Link className="button quick" to="/navigate?destination=nearest-restaurant&start=1">🍽 Nearest restaurant</Link>
        <Link className="button quick" to="/navigate?destination=nearest-toilet&start=1">🚻 Nearest toilet</Link>
        <Link className="button quick" to="/navigate?destination=nearest-first-aid&start=1">⛑ Nearest first aid</Link>
        <Link className="button quick" to="/navigate?destination=nearest-information&start=1">ℹ️ Nearest information</Link>
        <Link className="button quick" to="/navigate?destination=hotel&start=1">🏨 Return to hotel</Link>
        <a className="quick emergency" href="tel:112">📞 Emergency 112</a>
      </div>
      <p className="muted small">The panorama is an illustration, not to scale, so routes and your position are shown on the geographic live map instead of being drawn inaccurately here.</p>
      <div className="notice">
        <label>Load your private Three Valleys map <input type="file" accept="image/jpeg,image/png" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; if (file) void chooseMap(file); e.target.value = ''; }} /></label>
        <p className="small">Choose the converted original map once. It is stored on this device, not uploaded. Browser storage may be cleared or evicted. Use only the same map artwork for saved marker positions.</p>
        {busy && <p className="small">Loading map…</p>}
        {saved && <p className="small">Map saved on this device.</p>}
        {localMap && <button type="button" disabled={busy} onClick={() => void forgetMap()}>Remove private map</button>}
        {mapError && <p role="alert">{mapError}</p>}
      </div>
      {!config.image && (
        <p className="notice">
          The official Les 3 Vallées piste map hasn't been added yet, so a placeholder grid is shown. Once the PDF is
          supplied it is converted to a high-resolution image and the markers are positioned on it in edit mode.
        </p>
      )}

      <div className="map-layout">
        <div className="map-col">
          <PisteMapViewer
            config={config}
            markers={config.image ? markers : []}
            selectedId={selectedId}
            onSelect={select}
            showLabels={showLabels}
            placingId={config.image ? placingId : null}
            onPlace={onPlace}
            focusId={focusId}
          />
          <div className="layers" role="group" aria-label="Map layers">
            <label className="chip">
              <input type="checkbox" checked={showRestaurants} onChange={(e) => setShowRestaurants(e.target.checked)} /> Restaurants
            </label>
            <label className="chip">
              <input type="checkbox" checked={showPlaces} onChange={(e) => setShowPlaces(e.target.checked)} /> Hotel
            </label>
            <label className="chip">
              <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} /> Names
            </label>
            {FUTURE_LAYERS.map(([name, phase]) => (
              <label key={name} className="chip disabled" title={`Coming in ${phase}`}>
                <input type="checkbox" disabled /> {name} <span className="muted small">({phase})</span>
              </label>
            ))}
          </div>
        </div>

        {selected && (
          <div className="panel-col">
            <RestaurantPanel r={selected} onClose={() => select(null)} />
          </div>
        )}
      </div>

      <h2>Restaurant key</h2>
      <p className="small">Hover over a number to see its name, or tap to open details. Select a restaurant below to locate it.</p>
      <p className="notice">Restaurant pins are provisional planning locations, not verified navigation points. Check official access and live piste status before skiing. All eleven restaurants have provisional pins; exact positions remain subject to review.</p>
      <div className="marker-list">
        {restaurants.map((r) => {
          const placed = !!posOf(r.id, r.mapPosition);
          return (
            <button
              key={r.id}
              type="button"
              className={`marker-list-item${r.id === selectedId ? ' on' : ''}${placed ? '' : ' unplaced'}`}
              onClick={() => (placed ? focus(r.id) : select(r.id))}
            >
              <span className="map-key-number">{r.number}</span> {r.nickname === 'Eagle Nest' ? `🦅 ${r.nickname} (${r.name})` : displayName(r, false)}
              {!placed && <span className="muted small"> · not positioned yet</span>}
            </button>
          );
        })}
      </div>

      {admin && config.image && (
        <AdminMarkers
          unplacedCount={unplaced.length}
          placingId={placingId}
          setPlacingId={setPlacingId}
        />
      )}
      {!admin && unplaced.length > 0 && (
        <p className="muted small">
          {unplaced.length} markers still need positioning. Turn on edit mode in Settings to place them.
        </p>
      )}
    </section>
  );
}

function AdminMarkers({
  unplacedCount,
  placingId,
  setPlacingId,
}: {
  unplacedCount: number;
  placingId: string | null;
  setPlacingId: (id: string | null) => void;
}) {
  const data = useUserData();
  const items = [
    ...restaurants.map((r) => ({ id: r.id, name: `${r.number}. ${r.name}`, base: r.mapPosition })),
    ...places.map((p) => ({ id: p.id, name: p.name, base: p.mapPosition })),
  ];
  const exportJson = JSON.stringify(
    Object.fromEntries(items.map((i) => [i.id, data.mapPositions[i.id] ?? i.base ?? null])),
    null,
    2,
  );

  return (
    <div className="admin-box">
      <h2>Edit marker positions</h2>
      <p className="small">
        Choose <strong>Place</strong>, then tap the map. Positions are saved on this device. When they're right, copy the
        JSON and give it to the developer (or paste it into <code>src/data/restaurants.json</code> /{' '}
        <code>places.json</code> as <code>mapPosition</code>) so everyone gets them. {unplacedCount} still unplaced.
      </p>
      <ul className="admin-list">
        {items.map((i) => {
          const local = data.mapPositions[i.id];
          const pos = local ?? i.base;
          return (
            <li key={i.id}>
              <span>
                {i.name}
                <span className="muted small block">
                  {pos ? `x ${pos.x.toFixed(3)}, y ${pos.y.toFixed(3)}${local ? ' (edited here)' : ''}` : 'not placed'}
                </span>
              </span>
              <span className="admin-buttons">
                <button type="button" className={placingId === i.id ? 'on' : ''} onClick={() => setPlacingId(placingId === i.id ? null : i.id)}>
                  {placingId === i.id ? 'Cancel' : 'Place'}
                </button>
                {local && (
                  <button type="button" onClick={() => setMapPosition(i.id, null)}>
                    Undo edit
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <details>
        <summary>Positions as JSON</summary>
        <textarea readOnly rows={10} value={exportJson} className="code" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" onClick={() => navigator.clipboard?.writeText(exportJson)}>
          Copy JSON
        </button>
      </details>
    </div>
  );
}
