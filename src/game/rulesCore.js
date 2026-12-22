export const RULE_THREE_PT_RADIUS = 5.4;

export function isOutsideArc(x, z, targetHoopX) {
  return Math.hypot(x - targetHoopX, z) >= RULE_THREE_PT_RADIUS;
}

export function computeScoreDelta(basePoints, isGamebreaker, gbLevel) {
  if (isGamebreaker && gbLevel === 2) {
    return { add: 3, subtract: 2 };
  }
  if (isGamebreaker && gbLevel === 1) {
    return { add: basePoints + 1, subtract: 1 };
  }
  return { add: basePoints, subtract: 0 };
}

export function applyScoreChange(scores, scoringTeam, delta) {
  const next = [scores[0], scores[1]];
  const opp = scoringTeam === 0 ? 1 : 0;
  next[scoringTeam] = Math.max(0, next[scoringTeam] + delta.add);
  next[opp] = Math.max(0, next[opp] - delta.subtract);
  return next;
}

export function checkWinner(scores, targetScore) {
  if (scores[0] >= targetScore && scores[0] - scores[1] >= 2) return 0;
  if (scores[1] >= targetScore && scores[1] - scores[0] >= 2) return 1;
  return -1;
}

export function computeTrickAward(basePts, multiplier, repeated) {
  const mult = Math.max(1, Math.min(5, multiplier));
  return Math.round(basePts * mult * (repeated ? 0.5 : 1));
}

export function addGamebreakerFill(currentMeter, pendingTrickPoints, scoredPoints) {
  const fromTricks = pendingTrickPoints / 220;
  const baseBucket = scoredPoints >= 2 ? 16 : 11;
  return Math.min(200, Math.round((currentMeter + fromTricks + baseBucket) * 10) / 10);
}

export function computeShotMakeChance(timingError, contestDist, shotRating, isOutside, gbBoost) {
  const timingQuality = Math.max(0, 1 - timingError / 0.28);
  const ratingBonus = (shotRating - 70) / 160;
  const contestPenalty = contestDist < 1.25 ? 0.3 : contestDist < 2.2 ? 0.14 : 0;
  const rangePenalty = isOutside ? 0.08 : 0;
  const gbBonus = gbBoost ? 0.22 : 0;
  const chance = 0.22 + timingQuality * 0.62 + ratingBonus - contestPenalty - rangePenalty + gbBonus;
  return Math.max(0.08, Math.min(0.98, chance));
}
