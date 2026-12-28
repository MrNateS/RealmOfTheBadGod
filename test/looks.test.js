import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, SPARE, PLACES, placeLook } from '../client/looks.js';
import { FILTERS } from '../client/filters.js';
import { DUNGEONS, BIOMES } from '../shared/enemies.js';

test('every look is its own mix of known filters and keeps enemy shots on top', () => {
  const all = [...LOOKS, ...SPARE];
  assert.equal(new Set(all.map((l) => l.key)).size, all.length);
  assert.equal(new Set(all.map((l) => JSON.stringify(l.filters))).size, all.length);
  for (const l of all) {
    assert.ok(l.filters.some(([n]) => n === 'shots'), l.key);
    for (const [name, opts] of l.filters) assert.ok(!/undefined|NaN/.test(FILTERS[name](opts ?? {})), `${l.key}: ${name}`);
  }
});

test('every place with a look of its own exists, and so does the look', () => {
  for (const key of Object.keys(PLACES)) { assert.ok(DUNGEONS[key] || BIOMES.some((b) => b.key === key), key); assert.ok(placeLook(key), key); }
  assert.equal(placeLook('hearth'), null);
});
