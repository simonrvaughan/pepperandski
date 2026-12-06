import { describe, expect, it } from 'vitest';
import { net, coords } from './fixtures';
import {
  edgeRejection, endAnchors, matchFix, nearestFacilities, routeToTargets, startAnchors, edgeTitle,
  type Anchor, type RouteOptions, type StatusEntry,
} from '../src/services/skiNetwork';

const planning: RouteOptions = { mode: 'planning', excludeBlack: true, excludeRed: false };
const village: Anchor[] = [{ node: 0, accessMetres: 0, point: coords[0] }];
const restaurant = () => [{ label: 'Chez Test', anchors: endAnchors(net(), coords[3], 50) }];
const names = (r: { legs: { edge: { name: string | null } }[] }) => r.legs.map((l) => l.edge.name);

describe('directed routing', () => {
  it('finds the quickest planning route using real edge names', () => {
    const res = routeToTargets(net(), village, restaurant(), planning);
    expect('routes' in res).toBe(true);
    if (!('routes' in res)) return;
    expect(names(res.routes[0])).toEqual(['Alpha', 'Blue Fox', 'Red Hare']);
    expect(res.routes[0].mode).toBe('planning');
    expect(res.routes[0].seconds).toBeGreaterThan(700);
  });
  it('never rides a lift downhill or skis a piste uphill', () => {
    // from the junction there is no way back up Blue Fox to the lift top
    const n = net();
    const res = routeToTargets(n, [{ node: 2, accessMetres: 0, point: coords[2] }], [{ label: 'top', anchors: [{ node: 1, accessMetres: 0, point: coords[1] }] }], planning);
    if (!('routes' in res)) throw new Error(res.reason);
    // must go down Green Home and up Alpha again
    expect(names(res.routes[0])).toEqual(['Green Home', 'Alpha']);
    const back = routeToTargets(n, [{ node: 1, accessMetres: 0, point: coords[1] }], [{ label: 'village', anchors: [{ node: 4, accessMetres: 0, point: coords[4] }] }], planning);
    if (!('routes' in back)) throw new Error(back.reason);
    expect(names(back.routes[0])).not.toContain('Beta');
  });
});

describe('difficulty exclusions', () => {
  it('excludes black by default and never silently includes it', () => {
    const res = routeToTargets(net(), village, restaurant(), planning);
    if (!('routes' in res)) throw new Error();
    expect(res.routes[0].legs.some((l) => l.edge.difficulty === 'black')).toBe(false);
  });
  it('uses black when the user allows it and it is quicker', () => {
    const res = routeToTargets(net(), village, restaurant(), { ...planning, excludeBlack: false });
    if (!('routes' in res)) throw new Error();
    expect(names(res.routes[0])).toContain('Black Wolf');
  });
  it('finds an alternative without red runs', () => {
    const res = routeToTargets(net(), village, restaurant(), { ...planning, excludeRed: true });
    if (!('routes' in res)) throw new Error();
    expect(res.routes[0].legs.every((l) => l.edge.difficulty !== 'red')).toBe(true);
    expect(names(res.routes[0])).toEqual([null, 'Beta', 'Blue Owl']);
    expect(res.routes[0].usesDerivedLinks).toBe(1);
  });
  it('explains when no route fits the preferences and offers, not applies, an alternative', () => {
    const n = net();
    const avoid = new Set([7]); // the walkway
    const res = routeToTargets(n, village, restaurant(), { ...planning, excludeRed: true, avoid });
    expect('reason' in res).toBe(true);
    if ('routes' in res) return;
    expect(res.reason).toMatch(/preferences/);
    expect(res.detail.join(' ')).toMatch(/Red Hare/);
    expect(res.alternative?.prefs.excludeRed).toBe(false);
  });
});

describe('closures and live mode', () => {
  const fresh = (state: StatusEntry['state'], now: number, ageMs = 60_000): StatusEntry => ({ state, checkedAt: now - ageMs, source: 'test' });
  const now = Date.UTC(2027, 0, 11, 10);
  it('refuses a live route when status is unknown', () => {
    const res = routeToTargets(net(), village, restaurant(), { ...planning, mode: 'live', now });
    expect('reason' in res && res.reason).toMatch(/No confirmed live route/);
  });
  it('treats stale status as not open', () => {
    const e = net().edges[0];
    expect(edgeRejection(e, { ...planning, mode: 'live', now, status: () => fresh('open', now, 20 * 60_000) })).toBe('status-stale');
  });
  it('routes around a closed lift in live mode', () => {
    const status = (e: { name: string | null }) => fresh(e.name === 'Alpha' ? 'closed' : 'open', now);
    const res = routeToTargets(net(), village, restaurant(), { ...planning, mode: 'live', now, status });
    if (!('routes' in res)) throw new Error(res.reason);
    expect(names(res.routes[0])).not.toContain('Alpha');
    expect(res.routes[0].mode).toBe('live');
  });
  it('excludes a lift that closes before arrival', () => {
    const status = (e: { name: string | null }) => ({ ...fresh('open', now), closesAt: e.name === 'Alpha' ? now + 60_000 : null });
    const res = routeToTargets(net(), village, restaurant(), { ...planning, mode: 'live', now, status });
    if (!('routes' in res)) throw new Error(res.reason);
    expect(names(res.routes[0])).not.toContain('Alpha');
  });
  it('never treats closed as open in planning mode either when the user marks it avoided', () => {
    const res = routeToTargets(net(), village, restaurant(), { ...planning, avoid: new Set([0]) });
    if (!('routes' in res)) throw new Error();
    expect(names(res.routes[0])).not.toContain('Alpha');
  });
});

describe('nearest facility', () => {
  it('ranks by network travel time and ignores facilities off the network', () => {
    const res = nearestFacilities(net(), village, 'restaurant', planning);
    if (!('routes' in res)) throw new Error(res.reason);
    expect(res.routes.map((r) => r.destination.label)).toEqual(['Chez Test']);
  });
  it('finds a toilet at the lift top', () => {
    const res = nearestFacilities(net(), village, 'toilet', planning);
    if (!('routes' in res)) throw new Error(res.reason);
    expect(names(res.routes[0])).toEqual(['Alpha']);
  });
});

describe('route geometry and anchoring', () => {
  it('route geometry starts at the start and ends at the destination', () => {
    const res = routeToTargets(net(), village, restaurant(), planning);
    if (!('routes' in res)) throw new Error();
    const g = res.routes[0].geometry;
    expect(g[0]).toEqual(coords[0]);
    expect(Math.abs(g[g.length - 1][0] - coords[3][0])).toBeLessThan(1e-4);
  });
  it('start anchors never board a lift mid-span', () => {
    const mid: [number, number] = [(coords[0][0] + coords[1][0]) / 2, (coords[0][1] + coords[1][1]) / 2];
    const a = startAnchors(net(), mid, 60);
    expect(a.every((x) => x.edge == null || net().edges[x.edge].kind !== 'lift')).toBe(true);
  });
  it('titles use real names and types', () => {
    expect(edgeTitle(net().edges[0])).toBe('Alpha chairlift');
    expect(edgeTitle(net().edges[1])).toBe('Blue Fox blue piste');
  });
});

describe('GPS map matching', () => {
  const n = net();
  it('rejects inaccurate fixes', () => {
    expect(matchFix(n, { lat: coords[2][1], lon: coords[2][0], accuracy: 120, timestamp: 0 }).status).toBe('inaccurate');
  });
  it('matches a fix on a single piste', () => {
    const p = [(coords[2][0] + coords[3][0]) / 2, (coords[2][1] + coords[3][1]) / 2];
    const m = matchFix(n, { lat: p[1], lon: p[0], accuracy: 8, timestamp: 0 });
    expect(m.status).toBe('matched');
    if (m.status === 'matched') expect(m.candidate.edge.name).toBe('Red Hare');
  });
  it('asks for confirmation when two pistes are equally close', () => {
    const m = matchFix(n, { lat: coords[2][1] + 0.0003, lon: coords[2][0] - 0.0004, accuracy: 25, timestamp: 0 });
    expect(['ambiguous', 'matched']).toContain(m.status);
    const near = matchFix(n, { lat: coords[2][1], lon: coords[2][0], accuracy: 10, timestamp: 0 });
    expect(near.status).toBe('ambiguous');
  });
  it('reports off-network positions', () => {
    expect(matchFix(n, { lat: 45.4, lon: 6.7, accuracy: 5, timestamp: 0 }).status).toBe('off-network');
  });
  it('uses heading to pick the lift when moving uphill along it', () => {
    const mid = [(coords[0][0] + coords[1][0]) / 2, (coords[0][1] + coords[1][1]) / 2];
    const m = matchFix(n, { lat: mid[1], lon: mid[0], accuracy: 5, heading: 0, speed: 4, timestamp: 0 });
    expect(m.status).toBe('matched');
    if (m.status === 'matched') expect(m.candidate.edge.name).toBe('Alpha');
  });
});
