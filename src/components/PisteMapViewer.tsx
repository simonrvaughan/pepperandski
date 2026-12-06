import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MapPosition, PisteMapConfig } from '../types';

export interface MapMarker {
  id: string;
  kind: 'restaurant' | 'hotel' | 'start-point';
  label: string;
  /** shown inside the marker: a number, an emoji, or a letter */
  glyph: string;
  pos: MapPosition;
  eagle?: boolean;
  dimmed?: boolean;
  visited?: boolean;
  favourite?: boolean;
}

interface View {
  scale: number;
  x: number;
  y: number;
}

interface Props {
  config: PisteMapConfig;
  markers: MapMarker[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  showLabels: boolean;
  /** when set, a tap on the map places this id at the tapped point */
  placingId: string | null;
  onPlace: (id: string, pos: MapPosition) => void;
  /** centre the view on this marker whenever the value changes */
  focusId: string | null;
}

const TAP_SLOP = 8;

/**
 * Zoomable, pannable piste-map image with markers anchored to image coordinates.
 * Works with mouse (drag, wheel), touch (one-finger pan, pinch zoom) and keyboard
 * (buttons). No map library: the map is an illustrated panorama, not a geographic
 * projection, so markers are stored as fractions of the image size.
 */
export default function PisteMapViewer({
  config,
  markers,
  selectedId,
  onSelect,
  showLabels,
  placingId,
  onPlace,
  focusId,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ scale: 0.2, x: 0, y: 0 });
  const [fullscreen, setFullscreen] = useState(false);
  const fitRef = useRef(0.2);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; downMarker: string | null; startDist: number; lastMid: { x: number; y: number } | null }>({
    moved: 0,
    downMarker: null,
    startDist: 0,
    lastMid: null,
  });

  const { width: W, height: H } = config;

  const clamp = useCallback(
    (v: View): View => {
      const box = boxRef.current;
      if (!box) return v;
      const cw = box.clientWidth;
      const ch = box.clientHeight;
      const minScale = fitRef.current * 0.8;
      const maxScale = Math.max(fitRef.current * 10, 3);
      const scale = Math.min(maxScale, Math.max(minScale, v.scale));
      // keep at least a third of the viewport covered by the map
      const mw = W * scale;
      const mh = H * scale;
      const x = Math.min(cw * 0.66, Math.max(cw * 0.34 - mw, v.x));
      const y = Math.min(ch * 0.66, Math.max(ch * 0.34 - mh, v.y));
      return { scale, x, y };
    },
    [W, H],
  );

  const reset = useCallback(() => {
    const box = boxRef.current;
    if (!box) return;
    const cw = box.clientWidth;
    const ch = box.clientHeight;
    const fit = Math.min(cw / W, ch / H);
    fitRef.current = fit;
    setView({ scale: fit, x: (cw - W * fit) / 2, y: (ch - H * fit) / 2 });
  }, [W, H]);

  useLayoutEffect(() => {
    reset();
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      const cw = box.clientWidth;
      const ch = box.clientHeight;
      fitRef.current = Math.min(cw / W, ch / H);
      setView((v) => clamp(v));
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [reset, clamp, W, H, fullscreen]);

  const zoomAt = useCallback(
    (factor: number, cx: number, cy: number) => {
      setView((v) => {
        const next = clamp({ ...v, scale: v.scale * factor });
        const k = next.scale / v.scale;
        return clamp({ scale: next.scale, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k });
      });
    },
    [clamp],
  );

  const zoomCentre = (factor: number) => {
    const box = boxRef.current;
    if (box) zoomAt(factor, box.clientWidth / 2, box.clientHeight / 2);
  };

  // wheel zoom (needs a non-passive listener to stop the page scrolling)
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = box.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left, e.clientY - rect.top);
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // centre on a marker when asked
  useEffect(() => {
    if (!focusId) return;
    const m = markers.find((mk) => mk.id === focusId);
    const box = boxRef.current;
    if (!m || !box) return;
    setView((v) => {
      const scale = Math.max(v.scale, fitRef.current * 2.5);
      return clamp({ scale, x: box.clientWidth / 2 - m.pos.x * W * scale, y: box.clientHeight / 2 - m.pos.y * H * scale });
    });
    // markers intentionally omitted: only re-centre when the focus target changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, clamp, W, H]);

  // Escape leaves full screen
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFullscreen(false);
    window.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
    };
  }, [fullscreen]);

  const local = (e: { clientX: number; clientY: number }) => {
    const rect = boxRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.map-controls')) return;
    boxRef.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    const g = gesture.current;
    if (pointers.current.size === 1) {
      g.moved = 0;
      g.downMarker = (e.target as HTMLElement).closest<HTMLElement>('[data-marker]')?.dataset.marker ?? null;
    }
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      g.startDist = Math.hypot(a.x - b.x, a.y - b.y);
      g.lastMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      g.moved = TAP_SLOP + 1; // a pinch is never a tap
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    if (pointers.current.size === 1) {
      const dx = p.x - prev.x;
      const dy = p.y - prev.y;
      g.moved += Math.abs(dx) + Math.abs(dy);
      if (g.moved > TAP_SLOP) setView((v) => clamp({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const factor = g.startDist ? dist / g.startDist : 1;
      g.startDist = dist;
      const last = g.lastMid ?? mid;
      g.lastMid = mid;
      setView((v) => {
        const scaled = clamp({ ...v, scale: v.scale * factor });
        const k = scaled.scale / v.scale;
        return clamp({
          scale: scaled.scale,
          x: mid.x - (last.x - v.x) * k,
          y: mid.y - (last.y - v.y) * k,
        });
      });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size === 1) {
      // finished a pinch; continue panning with the remaining finger
      g.lastMid = null;
      return;
    }
    if (pointers.current.size > 0 || !p || g.moved > TAP_SLOP) return;
    if (placingId) {
      const pos = {
        x: Math.min(1, Math.max(0, (p.x - view.x) / (W * view.scale))),
        y: Math.min(1, Math.max(0, (p.y - view.y) / (H * view.scale))),
      };
      onPlace(placingId, { x: round(pos.x), y: round(pos.y) });
      return;
    }
    onSelect(g.downMarker);
  };

  const onPointerCancel = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };

  return (
    <div className={`map-shell${fullscreen ? ' fullscreen' : ''}${placingId ? ' placing' : ''}`}>
      <div
        ref={boxRef}
        className="map-box"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        role="application"
        aria-label={`${config.title}. Drag to pan, pinch or scroll to zoom.`}
      >
        <div
          className="map-stage"
          style={{ width: W, height: H, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        >
          {config.image ? (
            <img src={config.image} width={W} height={H} alt={config.title} draggable={false} className="map-image" />
          ) : (
            <PlaceholderMap width={W} height={H} />
          )}
          {markers.map((m) => (
            <button
              key={m.id}
              type="button"
              data-marker={m.id}
              className={[
                'marker',
                m.kind,
                m.eagle ? 'eagle' : '',
                m.id === selectedId ? 'selected' : '',
                m.dimmed ? 'dimmed' : '',
                m.visited ? 'visited' : '',
              ].join(' ')}
              style={{ left: m.pos.x * W, top: m.pos.y * H, transform: `translate(-50%, -50%) scale(${1 / view.scale})` }}
              onClick={(e) => {
                // keyboard activation only; pointer taps are handled in onPointerUp
                if (e.detail === 0) onSelect(m.id);
              }}
              aria-label={`${m.kind === 'restaurant' ? m.glyph + '. ' : ''}${m.label}`}
              aria-pressed={m.id === selectedId}
            >
              <span className="marker-dot">{m.glyph}</span>
              
              <span className={`marker-label${showLabels ? ' always-visible' : ' hover-only'}`} aria-hidden="true">{m.label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="map-controls">
        <button type="button" onClick={() => zoomCentre(1.5)} aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={() => zoomCentre(1 / 1.5)} aria-label="Zoom out">
          −
        </button>
        <button type="button" onClick={reset} aria-label="Reset map position">
          ⟲
        </button>
        <button type="button" onClick={() => setFullscreen((f) => !f)} aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}>
          {fullscreen ? '✕' : '⛶'}
        </button>
      </div>
      {placingId && <div className="map-hint">Tap the map where this marker belongs.</div>}
    </div>
  );
}

const round = (n: number) => Math.round(n * 10000) / 10000;

/** Shown until the official piste map has been converted (see scripts/convert-piste-map.sh). */
function PlaceholderMap({ width, height }: { width: number; height: number }) {
  const lines = [];
  for (let x = 0; x <= width; x += 200) lines.push(<line key={`x${x}`} x1={x} y1={0} x2={x} y2={height} />);
  for (let y = 0; y <= height; y += 200) lines.push(<line key={`y${y}`} x1={0} y1={y} x2={width} y2={y} />);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="map-image placeholder" aria-hidden="true">
      <defs>
        <linearGradient id="ph-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dfe9f3" />
          <stop offset="1" stopColor="#f7fafc" />
        </linearGradient>
      </defs>
      <rect width={width} height={height} fill="url(#ph-sky)" />
      <g stroke="#b9c9d8" strokeWidth="2">{lines}</g>
      <path
        d={`M0 ${height * 0.75} L${width * 0.15} ${height * 0.35} L${width * 0.3} ${height * 0.6} L${width * 0.5} ${height * 0.2} L${width * 0.68} ${height * 0.55} L${width * 0.85} ${height * 0.3} L${width} ${height * 0.65} L${width} ${height} L0 ${height} Z`}
        fill="#c9d8e6"
        opacity="0.6"
      />
      <text x={width / 2} y={height / 2 - 60} textAnchor="middle" fontSize="110" fontWeight="700" fill="#1a3a5c">
        Official piste map not loaded yet
      </text>
      <text x={width / 2} y={height / 2 + 70} textAnchor="middle" fontSize="64" fill="#36506b">
        This is a placeholder grid, not a map. Positions here are not real.
      </text>
    </svg>
  );
}
