import test from 'node:test';
import assert from 'node:assert/strict';
import { OPEN_SKY, skyAt } from '../client/light.js';

test('the sky changes smoothly through the day, and noon is brighter than midnight', () => {
  const sum = (s) => [...s.all, ...s.sun].reduce((a, b) => a + b);
  let last = sum(skyAt(OPEN_SKY, 0));
  for (let i = 1; i <= 1000; i++) { const s = skyAt(OPEN_SKY, i / 1000), n = sum(s); assert.ok(Number.isFinite(n) && Math.abs(n - last) < 0.12, `jump at ${i / 1000}`); assert.ok(s.dark >= 0 && s.dark <= 1 && s.dir.y > 0); last = n; }
  assert.ok(sum(skyAt(OPEN_SKY, 0.5)) > 1.5 * sum(skyAt(OPEN_SKY, 0)));
});
