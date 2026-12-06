// Checks every data file: unique ids, provenance fields present, and verified records name a source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const files = ['resorts', 'restaurants', 'ski-routes', 'weather-locations', 'webcams'];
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
