import test from 'node:test';
import assert from 'node:assert/strict';
import { meterReading } from './reading.js';

test('an instrument with custom terminal IDs uses signed potential and its actual range', () => {
  const read = (voltage, options = {}) => meterReading({ red: 'P', black: 'ground', range: 6, voltage, ...options });
  assert.equal(read(0).angle, -58);
  assert.equal(read(3).angle, 0);
  assert.equal(read(6).angle, 58);
  assert.equal(read(6 + Number.EPSILON * 4).status, 'ready');
  assert.equal(read(6.4).status, 'overrange');
  assert.ok(read(-1.5).angle < -58);
  assert.equal(read(-1.5).status, 'reverse');
  assert.equal(read(null).status, 'floating');
  assert.equal(read(null, { red: null }).message, '红表笔悬空');
  assert.equal(read(0, { red: 'ground' }).status, 'same');
  assert.equal(read(0, { zeroMessage: '开关已断开' }).message, '开关已断开');
  assert.equal(read(3, { covered: true }).status, 'covered');
  assert.throws(() => read(Infinity), TypeError);
  assert.throws(() => read(0, { range: 0 }), RangeError);
});
