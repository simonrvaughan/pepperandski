// Data checks: unique ids, provenance, the 11 numbered restaurants, Eagle Nest, and fact shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const files = ['resorts', 'restaurants', 'ski-routes', 'weather-locations', 'webcams', 'places'];
const load = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}.json`, import.meta.url), 'utf8'));

for (const f of files) {
  test(`${f}.json has valid provenance`, () => {
    const rows = load(f);
    assert.ok(Array.isArray(rows));
    const ids = new Set();
    for (const r of rows) {
      assert.equal(typeof r.id, 'string');
      assert.ok(!ids.has(r.id), `duplicate id ${r.id}`);
      ids.add(r.id);
      assert.equal(typeof r.verified, 'boolean', `${r.id}: verified must be true/false`);
      assert.ok('source' in r && 'lastChecked' in r, `${r.id}: source and lastChecked required`);
      if (r.verified) {
        assert.ok(r.source, `${r.id}: verified records need a source`);
        assert.ok(r.lastChecked, `${r.id}: verified records need lastChecked`);
      }
    }
  });
}

test('references point at existing resorts and restaurants', () => {
  const resortIds = new Set(load('resorts').map((r) => r.id));
  const restaurantIds = new Set(load('restaurants').map((r) => r.id));
  for (const f of ['restaurants', 'ski-routes', 'weather-locations', 'webcams']) {
    for (const r of load(f)) assert.ok(resortIds.has(r.resortId), `${f}/${r.id}: unknown resort ${r.resortId}`);
  }
  for (const r of load('ski-routes')) {
    if (r.endsAtRestaurantId) assert.ok(restaurantIds.has(r.endsAtRestaurantId), `${r.id}: unknown restaurant`);
  }
});

test('the 11 restaurants keep their piste-map numbering', () => {
  const rows = load('restaurants');
  assert.equal(rows.length, 11);
  assert.deepEqual(rows.map((r) => r.number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test('Eagle Nest is Le Caribou, number 1, priority 1', () => {
  const eagle = load('restaurants').find((r) => r.nickname === 'Eagle Nest');
  assert.ok(eagle);
  assert.equal(eagle.name, 'Le Caribou');
  assert.equal(eagle.number, 1);
  assert.equal(eagle.priority, 1);
  assert.equal(eagle.icon, '🦅');
});

test('known restaurant websites from the brief are kept', () => {
  const byId = Object.fromEntries(load('restaurants').map((r) => [r.id, r]));
  assert.equal(byId['chez-pepe-nicolas'].website.value, 'https://gb.chezpepenicolas.com/');
  assert.equal(byId['le-dahlia'].website.value, 'https://www.ledahlia.com/');
  assert.equal(byId['la-ferme-de-reberty'].website.value, 'https://www.lafermedereberty.com/');
});

test('every fact has a valid status, and official facts cite a known source', () => {
  for (const r of load('restaurants')) {
    for (const [key, v] of Object.entries(r)) {
      if (!v || typeof v !== 'object' || !('status' in v)) continue;
      assert.ok(['official', 'unverified', 'conflict'].includes(v.status), `${r.id}.${key}: bad status ${v.status}`);
      assert.ok('value' in v && v.value !== null, `${r.id}.${key}: use null for unknown facts, not an empty value`);
      if (v.status !== 'unverified') assert.ok(v.source, `${r.id}.${key}: ${v.status} facts need a source`);
      if (v.source) assert.ok(r.sources[v.source], `${r.id}.${key}: unknown source key ${v.source}`);
      if (v.status === 'conflict') assert.ok(v.note, `${r.id}.${key}: conflicts need a note`);
    }
  }
});

test('map positions are fractions of the image', () => {
  for (const f of ['restaurants', 'places']) {
    for (const r of load(f)) {
      if (!r.mapPosition) continue;
      for (const k of ['x', 'y']) assert.ok(r.mapPosition[k] >= 0 && r.mapPosition[k] <= 1, `${f}/${r.id}: ${k} out of range`);
    }
  }
});
