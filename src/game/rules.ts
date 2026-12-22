import {
  addGamebreakerFill as _addGamebreakerFill,
  applyScoreChange as _applyScoreChange,
  checkWinner as _checkWinner,
  computeScoreDelta as _computeScoreDelta,
  computeShotMakeChance as _computeShotMakeChance,
  computeTrickAward as _computeTrickAward,
  isOutsideArc as _isOutsideArc,
} from './rulesCore.js';

export interface ScoreDelta {
  add: number;
  subtract: number;
}

export function isThreePointer(x: number, z: number, targetHoopX: number): boolean {
  return _isOutsideArc(x, z, targetHoopX);
}

export function computeScoreDelta(
  basePoints: number,
  isGamebreaker: boolean,
  gbLevel: 0 | 1 | 2,
): ScoreDelta {
  return _computeScoreDelta(basePoints, isGamebreaker, gbLevel);
}

export function applyScoreChange(
  scores: [number, number],
  scoringTeam: 0 | 1,
  delta: ScoreDelta,
): [number, number] {
  return _applyScoreChange(scores, scoringTeam, delta);
}

export function checkWinner(scores: [number, number], targetScore: number): -1 | 0 | 1 {
  return _checkWinner(scores, targetScore);
}

export function computeTrickAward(
  basePts: number,
  multiplier: number,
  repeated: boolean,
): number {
  return _computeTrickAward(basePts, multiplier, repeated);
}

export function addGamebreakerFill(
  currentMeter: number,
  pendingTrickPoints: number,
  scoredPoints: number,
): number {
  return _addGamebreakerFill(currentMeter, pendingTrickPoints, scoredPoints);
}

export function computeShotMakeChance(
  timingError: number,
  contestDist: number,
  shotRating: number,
  isOutside: boolean,
  gbBoost: boolean,
): number {
  return _computeShotMakeChance(timingError, contestDist, shotRating, isOutside, gbBoost);
}
