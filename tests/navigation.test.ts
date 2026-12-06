import { describe, expect, it } from 'vitest';
import { net, coords } from './fixtures';
import { endAnchors, routeToTargets, type Route } from '../src/services/skiNetwork';
import { announce, buildSteps, classifyTurn, navUpdate, newNavState, phraseText, remainingSeconds, simulatePosition, offset } from '../src/services/navigation';

const n = net();
const route = (): Route => {
  const res = routeToTargets(n, [{ node: 0, accessMetres: 0, point: coords[0] }], [{ label: 'Chez Test', anchors: endAnchors(n, coords[3], 50) }], { mode: 'planning', excludeBlack: true, excludeRed: false });
  if (!('routes' in res)) throw new Error(res.reason);
  return res.routes[0];
};

describe('instructions', () => {
  it('lists named lifts and pistes in order with an arrival step', () => {
    const steps = buildSteps(n, route(), 'Test Village');
    expect(steps.map((s) => s.kind)).toEqual(['start', 'lift', 'piste', 'piste', 'arrive']);
    expect(steps[1].text).toMatch(/Alpha chairlift/);
    expect(steps[2].text).toMatch(/Blue Fox blue piste/);
    expect(steps[4].text).toBe('You have arrived at Chez Test.');
    expect(steps[1].next).toBe(steps[2].text);
  });
  it('derives turn direction from geometry', () => {
    expect(classifyTurn(0)).toBe('straight');
    expect(classifyTurn(-40)).toBe('keep-left');
    expect(classifyTurn(90)).toBe('right');
    expect(classifyTurn(179)).toBe('back');
    const steps = buildSteps(n, route(), 'Test Village');
    // lift heads north, Blue Fox heads south-east: a sharp right/back when leaving the lift
    expect(steps[2].turn).not.toBeNull();
    expect(['right', 'sharp-right', 'back']).toContain(steps[2].turn);
  });
  it('names the other run at a junction', () => {
    const steps = buildSteps(n, route(), 'Test Village');
    expect(steps[3].junctionWith.join()).toMatch(/Green Home|Black Wolf/);
  });
});

describe('voice', () => {
  it('builds English phrases with real names and distances', () => {
    const steps = buildSteps(n, route(), 'Test Village');
    expect(phraseText(announce(steps[1], 150))).toBe('In 150 metres, take the Alpha chairlift up.');
    expect(phraseText(announce(steps[4], 0))).toBe('You have arrived at Chez Test.');
  });
  it('builds French phrases and marks names for French pronunciation', () => {
    const steps = buildSteps(n, route(), 'Test Village');
    const p = announce(steps[1], 100, 'fr-FR');
    expect(phraseText(p)).toBe('Dans 100 mètres, prenez le télésiège Alpha vers le sommet.');
    expect(p.parts.some((x) => x.name && x.text === 'Alpha')).toBe(true);
  });
  it('drops precise turns when GPS is unreliable', () => {
    const steps = buildSteps(n, route(), 'Test Village');
    expect(phraseText(announce(steps[2], 0, 'en-GB', false))).toMatch(/^Follow the Blue Fox/);
  });
});

describe('progression, simulation and rerouting', () => {
  it('simulation advances along the route and arrives', () => {
    const r = route();
    const a = simulatePosition(r, 10), b = simulatePosition(r, 400), end = simulatePosition(r, r.seconds + 5);
    expect(a.done).toBe(false);
    expect(b.lat).toBeGreaterThan(a.lat); // going up the lift (north)
    expect(end.done).toBe(true);
  });
  it('announces each manoeuvre once, gives advance warnings and detects arrival', () => {
    const r = route();
    const steps = buildSteps(n, r, 'Test Village');
    const st = newNavState();
    const spoken: string[] = [];
    let arrived = false;
    for (let t = 0; t <= r.seconds + 10; t += 5) {
      const f = simulatePosition(r, t);
      const u = navUpdate(r, steps, st, f);
      spoken.push(...u.speak.map(phraseText));
      arrived ||= u.arrived;
      expect(u.reroute).toBe(false);
    }
    expect(arrived).toBe(true);
    expect(spoken.filter((s) => /Blue Fox/.test(s)).length).toBeGreaterThanOrEqual(1);
    expect(spoken.filter((s) => /Blue Fox/.test(s)).length).toBeLessThanOrEqual(2);
    expect(spoken.some((s) => /^In \d+ metres/.test(s))).toBe(true);
    expect(spoken[spoken.length - 1]).toBe('You have arrived at Chez Test.');
    expect(new Set(spoken).size).toBe(spoken.length);
  });
  it('requests a reroute only after repeated reliable off-route fixes', () => {
    const r = route();
    const steps = buildSteps(n, r, 'Test Village');
    const st = newNavState();
    const pos = simulatePosition(r, 700, 150);
    expect(navUpdate(r, steps, st, { ...pos, accuracy: 80 }).reroute).toBe(false);
    expect(navUpdate(r, steps, st, pos).reroute).toBe(false);
    expect(navUpdate(r, steps, st, pos).reroute).toBe(false);
    const u = navUpdate(r, steps, st, pos);
    expect(u.reroute).toBe(true);
    expect(u.speak.map(phraseText)).toContain('You have left the route. Recalculating.');
  });
  it('estimates remaining time from progress', () => {
    const r = route();
    const steps = buildSteps(n, r, 'x');
    expect(remainingSeconds(steps, 0)).toBeCloseTo(r.seconds, 0);
    expect(remainingSeconds(steps, r.metres)).toBe(0);
  });
  it('offset moves a point sideways by roughly the requested distance', () => {
    const p = offset(coords[0], 90, 100);
    expect(Math.abs((p[0] - coords[0][0]) * 111320 * Math.cos((coords[0][1] * Math.PI) / 180) - 100)).toBeLessThan(1);
  });
});
