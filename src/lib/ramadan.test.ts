import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hijriOf, isRamadan, ramadanMonth } from './ramadan';

test('ramadan: Umm al-Qura calendar puts 1 Ramadan 1447 on 18 Feb 2026', () => {
  assert.deepEqual(hijriOf({ y: 2026, m: 2, d: 18 }), { year: 1447, month: 9, day: 1 });
  assert.equal(isRamadan({ y: 2026, m: 2, d: 17 }), false);
  assert.equal(isRamadan({ y: 2026, m: 3, d: 19 }), true);
  assert.equal(isRamadan({ y: 2026, m: 3, d: 20 }), false); // Eid al-Fitr
});

test('ramadan: inside Ramadan returns the whole current month', () => {
  const r = ramadanMonth({ y: 2026, m: 3, d: 1 });
  assert.equal(r.isNow, true);
  assert.equal(r.hijriYear, 1447);
  assert.equal(r.days.length, 30);
  assert.deepEqual(r.days[0], { y: 2026, m: 2, d: 18 });
  assert.deepEqual(r.days[29], { y: 2026, m: 3, d: 19 });
});

test('ramadan: outside Ramadan returns the next one (1448 starts 8 Feb 2027)', () => {
  const r = ramadanMonth({ y: 2026, m: 12, d: 8 });
  assert.equal(r.isNow, false);
  assert.equal(r.hijriYear, 1448);
  assert.deepEqual(r.days[0], { y: 2027, m: 2, d: 8 });
  assert.ok(r.days.length === 29 || r.days.length === 30);
});
