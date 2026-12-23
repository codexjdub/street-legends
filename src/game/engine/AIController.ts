import { BallState, Difficulty, HOOP_X, PlayerState } from '../types';

export interface AIDecision {
  moveX: number;
  moveZ: number;
  turbo: boolean;
  trick: boolean;
  shoot: boolean;
  passToIndex: number;
  alleyOop: boolean;
  block: boolean;
  steal: boolean;
  gamebreaker: boolean;
}

const EMPTY_DECISION: AIDecision = {
  moveX: 0,
  moveZ: 0,
  turbo: false,
  trick: false,
  shoot: false,
  passToIndex: -1,
  alleyOop: false,
  block: false,
  steal: false,
  gamebreaker: false,
};

export function computeAIDecision(
  player: PlayerState,
  players: PlayerState[],
  ball: BallState,
  possession: 0 | 1,
  difficulty: Difficulty,
  gbMeter: [number, number],
  isAttractMode: boolean,
  dt: number,
): AIDecision {
  const out: AIDecision = { ...EMPTY_DECISION };
  if (player.action === 'stumble' || player.action === 'dunk' || player.action === 'shoot') {
    return out;
  }

  const team = player.team;
  const oppTeam: 0 | 1 = team === 0 ? 1 : 0;
  const attackHoopX = team === 0 ? HOOP_X : -HOOP_X;
  const defendHoopX = team === 0 ? -HOOP_X : HOOP_X;
  const diffScale = isAttractMode ? 0.72 : difficulty === 'rookie' ? 0.45 : difficulty === 'street' ? 0.72 : 0.96;

  // Chase loose ball if nearest on team
  if (ball.mode === 'LOOSE') {
    const dx = ball.x - player.x;
    const dz = ball.z - player.z;
    const len = Math.hypot(dx, dz) || 1;
    out.moveX = dx / len;
    out.moveZ = dz / len;
    out.turbo = len > 2.2;
    if (ball.y > 2.1 && len < 1.6) out.block = true;
    return out;
  }

  // ON OFFENSE
  if (possession === team) {
    if (player.hasBall) {
      const distToHoop = Math.hypot(attackHoopX - player.x, player.z);
      const nearestDef = findNearestOpponent(player, players, oppTeam);
      const defDist = nearestDef ? Math.hypot(nearestDef.x - player.x, nearestDef.z - player.z) : 9;

      // Use Gamebreaker when full!
      if (gbMeter[team] >= 100 && Math.random() < dt * (isAttractMode ? 0.8 : 0.55 * diffScale)) {
        out.gamebreaker = true;
      }

      // Drive toward hoop while curving around a defender standing directly in front
      const dx = attackHoopX - player.x;
      let dz = -player.z * 0.42;
      if (nearestDef && defDist < 2.2) {
        // Angle slightly around the defender so players don't walk straight into each other
        const avoidZ = player.z >= nearestDef.z ? 1 : -1;
        dz += avoidZ * 2.4;
      }
      const len = Math.hypot(dx, dz) || 1;
      out.moveX = dx / len;
      out.moveZ = dz / len;
      out.turbo = distToHoop > 4.0 && defDist < 3.6;

      // Throw trick moves when guarded tightly
      if (
        player.trickCooldown <= 0 &&
        defDist < 2.5 &&
        defDist > 0.9 &&
        Math.random() < dt * (isAttractMode ? 2.4 : 1.1 * diffScale)
      ) {
        out.trick = true;
      }

      // Dunk in range
      if (distToHoop < 4.8) {
        out.shoot = true;
        out.turbo = true;
        return out;
      }

      // Sharpshooters pull up from outside the arc
      if (
        distToHoop > 5.5 &&
        distToHoop < 7.8 &&
        defDist > 1.9 &&
        player.profile.ratings.shot >= 88 &&
        Math.random() < dt * (isAttractMode ? 1.15 : 0.85 * diffScale)
      ) {
        out.shoot = true;
        return out;
      }

      // Pass or throw alley-oop to cutting teammate
      const teammates = players.filter((p) => p.active && p.team === team && p.index !== player.index);
      const cutter = teammates.find((tm) => Math.hypot(attackHoopX - tm.x, tm.z) < 4.6);
      if (cutter && Math.random() < dt * 0.65) {
        out.passToIndex = cutter.index;
        out.alleyOop = true;
      } else if (teammates.length > 0 && defDist < 1.45 && Math.random() < dt * 0.65) {
        out.passToIndex = teammates[0].index;
      }
      return out;
    }

    // Off-ball offensive teammate spacing: fill wide fast-break wings & corners (zero clumping!)
    const mates = players.filter((p) => p.active && p.team === team && p.index !== player.index && !p.hasBall);
    const slot = player.index % 2 === 0 ? 1 : -1;
    const isCutting = player.cutTimer > 0;
    if (!isCutting && player.cutCooldown <= 0 && Math.random() < dt * 0.28) {
      player.cutTimer = 1.65;
      player.cutCooldown = 4.5;
    }

    let targetX = attackHoopX + (team === 0 ? -5.8 : 5.8);
    let targetZ = slot * 4.8;
    if (isCutting) {
      targetX = attackHoopX + (team === 0 ? -2.4 : 2.4);
      targetZ = slot * 1.8;
      out.turbo = true;
    } else if (mates.length > 0 && mates[0].index < player.index) {
      targetX = attackHoopX + (team === 0 ? -3.4 : 3.4);
      targetZ = -slot * 4.4;
    }

    const dx = targetX - player.x;
    const dz = targetZ - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.45) {
      out.moveX = dx / dist;
      out.moveZ = dz / dist;
      out.turbo = dist > 3.5;
    }
    return out;
  }

  // ON DEFENSE: crisp 1.75-2.15m athletic guarding cushion (never walks into opponent's sprite!)
  const rawMark = players[player.defendTargetIndex];
  const mark =
    (rawMark && rawMark.active ? rawMark : null) ||
    players.find((p) => p.active && p.team === oppTeam && p.hasBall) ||
    players.find((p) => p.active && p.team === oppTeam);
  if (!mark) return out;

  const isGuardingBall = mark.hasBall || ball.carrierIndex === mark.index;
  const sideDir = defendHoopX < mark.x ? -1 : 1;
  const guardX = mark.x + sideDir * (isGuardingBall ? 1.72 : 2.15);
  const guardZ = mark.z * (isGuardingBall ? 0.94 : 0.86);
  const dx = guardX - player.x;
  const dz = guardZ - player.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.32) {
    out.moveX = dx / dist;
    out.moveZ = dz / dist;
    out.turbo = dist > 2.4;
  }

  if (isGuardingBall) {
    const ballDist = Math.hypot(mark.x - player.x, mark.z - player.z);
    if (
      (mark.action === 'dunk' || mark.action === 'shoot' || mark.action === 'gather') &&
      ballDist < 2.2 &&
      Math.random() < dt * (2.6 * diffScale)
    ) {
      out.block = true;
    }
    if (
      mark.action === 'pumpFake' &&
      ballDist < 2.4 &&
      Math.random() < dt * (1.8 * (1.25 - diffScale * 0.45))
    ) {
      out.block = true;
    }
    if (
      player.stealCooldown <= 0 &&
      ballDist < 1.35 &&
      mark.action !== 'dunk' &&
      Math.random() < dt * (0.55 * diffScale)
    ) {
      out.steal = true;
    }
  }

  return out;
}

function findNearestOpponent(
  player: PlayerState,
  players: PlayerState[],
  oppTeam: 0 | 1,
): PlayerState | null {
  let best: PlayerState | null = null;
  let bestDist = Infinity;
  for (const opp of players) {
    if (!opp.active || opp.team !== oppTeam) continue;
    const d = Math.hypot(opp.x - player.x, opp.z - player.z);
    if (d < bestDist) {
      bestDist = d;
      best = opp;
    }
  }
  return best;
}
