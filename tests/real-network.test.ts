// Acceptance tests A–D (brief §22) against the real imported Three Valleys network.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import locs from '../src/data/nav-locations.json';
import {
  facilityAnchors, matchFix, nearestFacilities, prepareNetwork, routeToTargets, startAnchors, edgeTitle,
  type Route, type RouteOptions, type LngLat,
} from '../src/services/skiNetwork';
import { buildSteps, fmtDuration, fmtDistance } from '../src/services/navigation';

const net = prepareNetwork(JSON.parse(readFileSync(new URL('../public/data/ski-network.json', import.meta.url), 'utf8')));
const P = (l: { lat: number; lon: number }): LngLat => [l.lon, l.lat];
const reberty = locs.places['reberty-2000'];
const caribou = locs.restaurants['le-caribou'];
const base: RouteOptions = { mode: 'planning', excludeBlack: true, excludeRed: false };
const describeRoute = (r: Route) => buildSteps(net, r, 'Reberty 2000').map((s) => `  - ${s.text}`).join('\n') + `\n  = ${fmtDuration(r.seconds)}, ${fmtDistance(r.metres)}`;
const toCaribou = (o: RouteOptions) => routeToTargets(net, startAnchors(net, P(reberty), 300), [{ label: 'Eagle Nest (Le Caribou)', anchors: facilityAnchors(net, caribou, 'restaurant') }], o);

describe('real network', () => {
  it('has a substantial directed graph', () => {
    expect(net.edges.filter((e) => e.kind === 'lift').length).toBeGreaterThan(150);
    expect(net.edges.filter((e) => e.kind === 'piste').length).toBeGreaterThan(1500);
  });

  it('Test A: Reberty 2000 to Eagle Nest, black excluded, red allowed', () => {
    const res = toCaribou(base);
    if (!('routes' in res)) throw new Error(`${res.reason} ${res.detail.join(' ')}`);
    const r = res.routes[0];
    console.log(`Test A\n${describeRoute(r)}`);
    expect(r.mode).toBe('planning');
    expect(r.legs.some((l) => l.edge.difficulty === 'black')).toBe(false);
    expect(r.legs.filter((l) => l.edge.kind === 'lift').every((l) => l.edge.name)).toBe(true);
    expect(r.seconds).toBeGreaterThan(20 * 60);
    expect(r.seconds).toBeLessThan(3 * 3600);
    // every lift ridden goes uphill, every piste skied goes down overall
    for (const l of r.legs) if (l.edge.kind === 'lift') expect(l.edge.up).toBeGreaterThan(0);
  });

  it('Test B: same route with red and black excluded', () => {
    const res = toCaribou({ ...base, excludeRed: true });
    if ('routes' in res) {
      console.log(`Test B\n${describeRoute(res.routes[0])}`);
      expect(res.routes[0].legs.every((l) => l.edge.difficulty !== 'red' && l.edge.difficulty !== 'black')).toBe(true);
    } else {
      console.log(`Test B: ${res.reason} ${res.detail.join(' ')}`);
      expect(res.reason).toMatch(/preferences|No connected/);
    }
  });

  for (const cat of ['restaurant', 'toilet', 'first-aid', 'information'] as const) {
    it(`Test C/D: nearest ${cat} from Reberty 2000`, () => {
      const res = nearestFacilities(net, startAnchors(net, P(reberty), 300), cat, base, 3);
      if (!('routes' in res)) { console.log(`nearest ${cat}: ${res.reason}`); expect(cat).not.toBe('restaurant'); return; }
      console.log(`nearest ${cat}: ${res.routes.map((r) => `${r.destination.label} ${fmtDuration(r.seconds)}`).join(' | ')}`);
      expect(res.routes.length).toBeGreaterThan(0);
      for (let i = 1; i < res.routes.length; i++) expect(res.routes[i].seconds).toBeGreaterThanOrEqual(res.routes[i - 1].seconds);
    });
  }

  it('every numbered restaurant and the hotel can be reached from the hotel (planning, reds allowed)', () => {
    const hotel = locs.places['belambra-neige-et-ciel'];
    const out: string[] = [];
    for (const [id, l] of Object.entries(locs.restaurants)) {
      const res = routeToTargets(net, startAnchors(net, P(hotel), 300), [{ label: id, anchors: facilityAnchors(net, l, 'restaurant') }], base);
      out.push(`${id}: ${'routes' in res ? `${fmtDuration(res.routes[0].seconds)} via ${[...new Set(res.routes[0].legs.filter((x) => x.edge.kind === 'lift').map((x) => x.edge.name))].join(', ')}` : res.reason}`);
      if ('routes' in res) {
        const back = routeToTargets(net, startAnchors(net, P(l), 250), [{ label: 'hotel', anchors: facilityAnchors(net, hotel, 'hotel') }], base);
        out.push(`   back: ${'routes' in back ? fmtDuration(back.routes[0].seconds) : back.reason}`);
      }
    }
    console.log(out.join('\n'));
    expect(out.filter((x) => /reach|route/i.test(x) && !/via/.test(x)).length).toBeLessThanOrEqual(2);
  });

  it('map-matches a point on a named piste', () => {
    const e = net.edges.find((x) => x.kind === 'piste' && x.name && x.metres > 400)!;
    const mid = e.geometry[Math.floor(e.geometry.length / 2)];
    const m = matchFix(net, { lat: mid[1], lon: mid[0], accuracy: 5, timestamp: 0 });
    expect(['matched', 'ambiguous']).toContain(m.status);
    if (m.status === 'matched') expect(edgeTitle(m.candidate.edge)).toContain(e.name!);
  });
});

import { buildCompactSteps } from '../src/services/navigation';
describe('compact instructions', () => {
  it('Belambra to Eagle Nest reads lift to lift', () => {
    const hotel = locs.places['belambra-neige-et-ciel'];
    const res = routeToTargets(net, startAnchors(net, P(hotel), 300), [{ label: 'Eagle Nest (Le Caribou)', anchors: facilityAnchors(net, caribou, 'restaurant') }], base);
    if (!('routes' in res)) throw new Error(res.reason);
    const r = res.routes[0];
    const steps = buildCompactSteps(r, 'Belambra Neige et Ciel');
    console.log(steps.map((s) => `  ${s.at.toFixed(0)}m: ${s.text}`).join('\n'));
    const lifts = r.legs.filter((l) => l.edge.kind === 'lift').length;
    expect(steps.length).toBeLessThanOrEqual(lifts * 2 + 3);
    expect(steps[1].text).toMatch(/^From Belambra Neige et Ciel, .* to the .*(chairlift|gondola|lift)/);
    expect(Math.abs(steps[steps.length - 1].at - r.metres)).toBeLessThan(5);
    for (let i = 1; i < steps.length; i++) expect(steps[i].at).toBeGreaterThanOrEqual(steps[i - 1].at);
  });
});

import { navUpdate, newNavState, simulatePosition, phraseText } from '../src/services/navigation';
import { routeVia } from '../src/services/skiNetwork';
describe('route editing and compact navigation', () => {
  const hotel = locs.places['belambra-neige-et-ciel'];
  const target = { label: 'Eagle Nest (Le Caribou)', anchors: facilityAnchors(net, caribou, 'restaurant') };
  const from = () => startAnchors(net, P(hotel), 300);
  it('removing a lift stage reroutes without it', () => {
    const res = routeToTargets(net, from(), [target], base);
    if (!('routes' in res)) throw new Error(res.reason);
    const lift = res.routes[0].legs.find((l) => l.edge.kind === 'lift' && l.edge.name === 'Mont de la Chambre')!;
    const avoid = new Set(net.edges.filter((e) => e.osm === lift.edge.osm).map((e) => e.i));
    const alt = routeToTargets(net, from(), [target], { ...base, avoid });
    if (!('routes' in alt)) throw new Error(alt.reason);
    expect(alt.routes[0].legs.some((l) => l.edge.osm === lift.edge.osm)).toBe(false);
    console.log('Without Mont de la Chambre:', alt.routes[0].legs.filter((l) => l.edge.kind === 'lift').map((l) => l.edge.name).join(', '));
  });
  it('a via stop forces the route through it', () => {
    const roc = net.edges.find((e) => e.kind === 'lift' && e.name === 'Roc 1')!;
    const top = roc.geometry[roc.geometry.length - 1];
    const res = routeVia(net, from(), [{ label: 'Roc 1 (top)', point: top }], target, base);
    if (!('routes' in res)) throw new Error(res.reason);
    expect(res.routes[0].legs.some((l) => l.edge.name === 'Roc 1')).toBe(true);
  });
  it('simulated navigation with compact steps announces each stage once and arrives', () => {
    const res = routeToTargets(net, from(), [target], base);
    if (!('routes' in res)) throw new Error(res.reason);
    const r = res.routes[0];
    const steps = buildCompactSteps(r, 'Belambra Neige et Ciel', { 'arrive': 'x' });
    const st = newNavState();
    const spoken: string[] = [];
    let arrived = false;
    for (let t = 0; t <= r.seconds + 30; t += 3) { const u = navUpdate(r, steps, st, simulatePosition(r, t)); spoken.push(...u.speak.map(phraseText)); arrived ||= u.arrived; expect(u.reroute).toBe(false); }
    console.log(spoken.join('\n'));
    expect(arrived).toBe(true);
    expect(new Set(spoken).size).toBe(spoken.length);
    expect(spoken.some((x) => /Mont de la Chambre/.test(x))).toBe(true);
  });
});
