import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addGamebreakerFill,
  applyScoreChange,
  checkWinner,
  computeScoreDelta,
  computeShotMakeChance,
  computeTrickAward,
  isOutsideArc,
} from '../src/game/rulesCore.js';

test('isOutsideArc distinguishes 1-pt interior from 2-pt arc shots', () => {
  assert.equal(isOutsideArc(8.0, 0, 10.35), false);
  assert.equal(isOutsideArc(4.2, 0, 10.35), true);
  assert.equal(isOutsideArc(-4.2, 0, -10.35), true);
  assert.equal(isOutsideArc(10.35, 5.5, 10.35), true);
});

test('computeScoreDelta handles normal, Level 1, and Level 2 Gamebreaker swings', () => {
  assert.deepEqual(computeScoreDelta(1, false, 0), { add: 1, subtract: 0 });
  assert.deepEqual(computeScoreDelta(2, false, 0), { add: 2, subtract: 0 });
  assert.deepEqual(computeScoreDelta(1, true, 1), { add: 2, subtract: 1 });
  assert.deepEqual(computeScoreDelta(2, true, 1), { add: 3, subtract: 1 });
  assert.deepEqual(computeScoreDelta(1, true, 2), { add: 3, subtract: 2 });
});

test('applyScoreChange clamps opponent score at zero', () => {
  assert.deepEqual(applyScoreChange([18, 16], 0, { add: 2, subtract: 1 }), [20, 15]);
  assert.deepEqual(applyScoreChange([5, 1], 0, { add: 3, subtract: 2 }), [8, 0]);
  assert.deepEqual(applyScoreChange([0, 10], 1, { add: 2, subtract: 1 }), [0, 12]);
});

test('checkWinner enforces target score and win-by-2', () => {
  assert.equal(checkWinner([20, 19], 21), -1);
  assert.equal(checkWinner([21, 20], 21), -1);
  assert.equal(checkWinner([21, 19], 21), 0);
  assert.equal(checkWinner([22, 20], 21), 0);
  assert.equal(checkWinner([11, 13], 11), 1);
});

test('computeTrickAward scales up to x5 and halves repeated tricks', () => {
  assert.equal(computeTrickAward(2500, 1, false), 2500);
  assert.equal(computeTrickAward(2500, 3, false), 7500);
  assert.equal(computeTrickAward(2500, 8, false), 12500);
  assert.equal(computeTrickAward(2500, 2, true), 2500);
});

test('addGamebreakerFill pockets up to 200 max', () => {
  assert.ok(addGamebreakerFill(0, 6000, 1) > 30);
  assert.equal(addGamebreakerFill(190, 8000, 2), 200);
});

test('computeShotMakeChance rewards green timing and penalizes heavy contests', () => {
  const greenOpen = computeShotMakeChance(0.01, 3.5, 92, false, false);
  const lateContested = computeShotMakeChance(0.24, 0.8, 92, true, false);
  const gbShot = computeShotMakeChance(0.12, 1.8, 82, false, true);
  assert.ok(greenOpen > 0.85, `expected open green shot > 0.85, got ${greenOpen}`);
  assert.ok(lateContested < 0.25, `expected contested late 3 < 0.25, got ${lateContested}`);
  assert.ok(gbShot > computeShotMakeChance(0.12, 1.8, 82, false, false));
});
