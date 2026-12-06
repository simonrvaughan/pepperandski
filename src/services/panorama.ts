/**
 * Approximate mapping from real positions (lat/lon) to the official panorama piste map, using a
 * thin-plate spline through hand-read lift-station control points (src/data/panorama-calibration.json).
 * The panorama is an artistic, not-to-scale drawing, so results are approximate: callers must say so.
 */
import calibration from '../data/panorama-calibration.json';

export interface CalPoint { name: string; lat: number; lon: number; x: number; y: number }
export interface Panorama { toImage(lat: number, lon: number): { x: number; y: number; inside: boolean }; width: number; height: number }

const R = 6371000;
const LAT0 = 45.33, LON0 = 6.56;
const local = (lat: number, lon: number): [number, number] => [
  ((lon - LON0) * Math.PI / 180) * R * Math.cos(LAT0 * Math.PI / 180) / 1000,
  ((lat - LAT0) * Math.PI / 180) * R / 1000,
];
const U = (r2: number) => (r2 === 0 ? 0 : r2 * Math.log(r2));

function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c || !M[c][c]) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Thin-plate spline fit; `smooth` (km² units) relaxes the fit to tolerate hand-read errors. */
export function fitPanorama(points: CalPoint[], width: number, height: number, smooth = 0.05): Panorama {
  const P = points.map((p) => local(p.lat, p.lon));
  const n = P.length;
  const A: number[][] = [];
  for (let i = 0; i < n; i++) {
    const row: number[] = [];
    for (let j = 0; j < n; j++) row.push(i === j ? smooth : U((P[i][0] - P[j][0]) ** 2 + (P[i][1] - P[j][1]) ** 2));
    row.push(1, P[i][0], P[i][1]);
    A.push(row);
  }
  for (let k = 0; k < 3; k++) A.push([...P.map((p) => (k === 0 ? 1 : p[k - 1])), 0, 0, 0]);
  const wx = solve(A, [...points.map((p) => p.x), 0, 0, 0]);
  const wy = solve(A, [...points.map((p) => p.y), 0, 0, 0]);
  // "inside" = within the area the control points cover (expanded convex hull), where the fit is meaningful
  const hull = convexHull(P);
  return {
    width, height,
    toImage(lat, lon) {
      const [u, v] = local(lat, lon);
      let x = wx[n] + wx[n + 1] * u + wx[n + 2] * v;
      let y = wy[n] + wy[n + 1] * u + wy[n + 2] * v;
      for (let i = 0; i < n; i++) {
        const k = U((u - P[i][0]) ** 2 + (v - P[i][1]) ** 2);
        x += wx[i] * k; y += wy[i] * k;
      }
      return { x, y, inside: distanceToHull(hull, [u, v]) < 1.2 };
    },
  };
}

function convexHull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], hi: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}
/** km outside the hull (0 when inside). */
function distanceToHull(h: [number, number][], q: [number, number]): number {
  let inside = true, best = Infinity;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length];
    if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) < 0) inside = false;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy));
  }
  return inside ? 0 : best;
}

export const panorama = fitPanorama(calibration.points, calibration.image.width, calibration.image.height);
