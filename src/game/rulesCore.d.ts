export const RULE_THREE_PT_RADIUS: number;
export function isOutsideArc(x: number, z: number, targetHoopX: number): boolean;
export function computeScoreDelta(
  basePoints: number,
  isGamebreaker: boolean,
  gbLevel: 0 | 1 | 2,
): { add: number; subtract: number };
export function applyScoreChange(
  scores: [number, number],
  scoringTeam: 0 | 1,
  delta: { add: number; subtract: number },
): [number, number];
export function checkWinner(scores: [number, number], targetScore: number): -1 | 0 | 1;
export function computeTrickAward(basePts: number, multiplier: number, repeated: boolean): number;
export function addGamebreakerFill(
  currentMeter: number,
  pendingTrickPoints: number,
  scoredPoints: number,
): number;
export function computeShotMakeChance(
  timingError: number,
  contestDist: number,
  shotRating: number,
  isOutside: boolean,
  gbBoost: boolean,
): number;
