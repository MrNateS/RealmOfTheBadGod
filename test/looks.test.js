import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, SPARE } from '../client/looks.js';
import { FILTERS } from '../client/filters.js';

test('every look is its own mix of known filters and keeps enemy shots on top', () => {
  const all = [...LOOKS, ...SPARE];
  assert.equal(new Set(all.map((l) => l.key)).size, all.length);
  assert.equal(new Set(all.map((l) => JSON.stringify(l.filters))).size, all.length);
  for (const l of all) {
    assert.ok(l.filters.some(([n]) => n === 'shots'), l.key);
    for (const [name, opts] of l.filters) assert.ok(!/undefined|NaN/.test(FILTERS[name](opts ?? {})), `${l.key}: ${name}`);
  }
});
