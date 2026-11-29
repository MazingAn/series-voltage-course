import test from 'node:test';
import assert from 'node:assert/strict';
import { solveDc } from './index.js';

const supply = { minus: 0, plus: 1, emf: 6, resistance: 1 };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} versus ${expected}`);

test('series and parallel branches obey KCL and conserve source power', () => {
  const series = solveDc(3, supply, [
    { id: 'up', a: 1, b: 2, resistance: 2 },
    { id: 'lower-reversed', a: 0, b: 2, resistance: 3 }
  ]);
  near(series.voltage[1], 5);
  near(series.voltage[2], 3);
  near(series.branches[1].current, -1);
  near(series.powerResidual, 0);
  const parallel = solveDc(2, supply, [
    { id: 'load', a: 1, b: 0, resistance: 6 },
    { id: 'second', a: 1, b: 0, resistance: 3 }
  ]);
  near(parallel.voltage[1], 4);
  near(parallel.sourceCurrent, parallel.branches[0].current + parallel.branches[1].current);
  near(parallel.powerResidual, 0);
});

test('disconnected islands float and malformed networks are rejected', () => {
  const island = { a: 2, b: 3, resistance: 10, id: 'isolated' };
  const open = solveDc(4, supply, [island]);
  assert.deepEqual(open.voltage, [0,6,null,null]);
  assert.equal(open.branches[0].current, 0);
  assert.throws(() => solveDc(4, supply, [island, island]));
  assert.throws(() => solveDc(4, { ...supply, minus: 1 }, []));
  for (const resistance of [0, -1, Infinity, NaN]) {
    assert.throws(() => solveDc(4, supply, [{ ...island, resistance }]));
  }
});
