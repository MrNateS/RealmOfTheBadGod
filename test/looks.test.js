import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS } from '../client/looks.js';
import { FILTERS } from '../client/filters.js';

test('every look is its own mix of known filters and keeps enemy shots on top', () => {
  assert.equal(LOOKS.length, 50);
  assert.equal(new Set(LOOKS.map((l) => l.key)).size, 50);
  assert.equal(new Set(LOOKS.map((l) => JSON.stringify(l.filters))).size, 50);
  for (const l of LOOKS) {
    assert.ok(l.filters.some(([n]) => n === 'shots'), l.key);
    for (const [name, opts] of l.filters) assert.ok(!/undefined|NaN/.test(FILTERS[name](opts ?? {})), `${l.key}: ${name}`);
  }
});
