// Small synthetic ski area for unit tests. Not real data: names are deliberately fictional.
import { prepareNetwork, type RawNetwork, type LngLat } from '../src/services/skiNetwork';

// Coordinates roughly 100 m apart around 45.30N, 6.55E.
const P = (x: number, y: number): LngLat => [6.55 + x * 0.00127, 45.3 + y * 0.0009];
//            0 Village(0,0)      1 LiftTop(0,10)     2 Junction(5,5)    3 Restaurant spot (8,2)
//            4 Bottom2 (10,0)    5 Top2 (10,8)
export const coords: LngLat[] = [P(0, 0), P(0, 10), P(5, 5), P(8, 2), P(10, 0), P(10, 8)];
const nodes: RawNetwork['nodes'] = coords.map((c, i) => [100 + i, c[1], c[0], [1800, 2400, 2100, 1950, 1850, 2300][i]]);
const line = (a: number, b: number): LngLat[] => [coords[a], coords[b]];
export const raw: RawNetwork = {
  meta: { attribution: 'test' },
  nodes,
  edges: [
    { f: 0, t: 1, k: 'lift', n: 'Alpha', lt: 'chair_lift', m: 1100, s: 420, ds: 'osm', up: 600, dn: 0, osm: 'way/1', g: line(0, 1) },
    { f: 1, t: 2, k: 'piste', n: 'Blue Fox', d: 'blue', m: 700, up: 0, dn: 300, osm: 'way/2', g: line(1, 2) },
    { f: 1, t: 2, k: 'piste', n: 'Black Wolf', d: 'black', m: 500, up: 0, dn: 300, osm: 'way/3', g: [coords[1], P(2, 9), coords[2]] },
    { f: 2, t: 3, k: 'piste', n: 'Red Hare', d: 'red', m: 450, up: 0, dn: 150, osm: 'way/4', g: line(2, 3) },
    { f: 2, t: 0, k: 'piste', n: 'Green Home', d: 'green', m: 750, up: 0, dn: 300, osm: 'way/5', g: line(2, 0) },
    { f: 4, t: 5, k: 'lift', n: 'Beta', lt: 'gondola', m: 900, s: 300, ds: 'estimate', up: 450, dn: 0, osm: 'way/6', g: line(4, 5) },
    { f: 5, t: 3, k: 'piste', n: 'Blue Owl', d: 'blue', m: 650, up: 0, dn: 350, osm: 'way/7', g: line(5, 3) },
    { f: 0, t: 4, k: 'link', n: null, m: 1270, up: 0, dn: 0, why: 'test-walkway', derived: true, g: line(0, 4) },
  ],
  facilities: [
    { id: 'node/1', c: 'restaurant', n: 'Chez Test', lat: coords[3][1], lon: coords[3][0] },
    { id: 'node/2', c: 'toilet', n: 'WC Top', lat: coords[1][1] + 0.0003, lon: coords[1][0] },
    { id: 'node/3', c: 'restaurant', n: 'Far Away', lat: 45.5, lon: 6.9 },
  ],
};
export const net = () => prepareNetwork(raw);
