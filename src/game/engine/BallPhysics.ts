import {
  BACKBOARD_X,
  BALL_RADIUS,
  BallState,
  GRAVITY,
  HALF_LENGTH,
  HALF_WIDTH,
  HOOP_X,
  PlayerState,
  RIM_Y,
} from '../types';

export interface BallCallbacks {
  onDribble: () => void;
  onPassCatch: (receiver: PlayerState, isAlleyOop: boolean) => void;
  onShotResult: (scored: boolean, value: number, isGamebreaker: boolean, team: 0 | 1, rimX: number) => void;
  onLoosePickup: (player: PlayerState) => void;
  onRimHit: (side: -1 | 1, intensity: number) => void;
}

export function createBallState(): BallState {
  return {
    mode: 'HELD',
    x: -2,
    y: 1.0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    carrierIndex: 1,
    lastTouchTeam: 0,
    lastTouchIndex: 1,
    passTargetIndex: -1,
    passFromX: 0,
    passFromY: 1,
    passFromZ: 0,
    passTimer: 0,
    passDuration: 0.25,
    targetHoopX: HOOP_X,
    shotWillMake: false,
    shotValue: 1,
    shotIsGamebreaker: false,
    shotQuality: 0.5,
    shotTime: 0,
    shotFlightDuration: 0.9,
    shotRimChecked: false,
    shotBackboardHit: false,
    shotScored: false,
    oopCatchWindowOpen: false,
    oopPressedInWindow: false,
    isFire: false,
    loosePickupCooldown: 0,
  };
}

export function launchPass(
  ball: BallState,
  from: PlayerState,
  to: PlayerState,
  isAlleyOop: boolean,
): void {
  from.hasBall = false;
  from.action = 'pass';
  from.actionTimer = 0.24;
  from.actionDuration = 0.24;
  from.facing = to.x >= from.x ? 1 : -1;

  ball.mode = isAlleyOop ? 'ALLEY_OOP' : 'PASS';
  ball.carrierIndex = -1;
  ball.lastTouchTeam = from.team;
  ball.lastTouchIndex = from.index;
  ball.passTargetIndex = to.index;
  ball.passFromX = from.x + from.facing * 0.4;
  ball.passFromY = from.y + 1.45;
  ball.passFromZ = from.z;
  ball.passTimer = 0;
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  ball.passDuration = isAlleyOop
    ? Math.max(0.42, Math.min(0.76, dist / 9.2))
    : Math.max(0.16, Math.min(0.36, dist / 20));
  ball.oopCatchWindowOpen = false;
  ball.oopPressedInWindow = false;
}

export function launchShot(
  ball: BallState,
  shooter: PlayerState,
  targetHoopX: number,
  willMake: boolean,
  value: number,
  isGamebreaker: boolean,
  quality: number,
): void {
  shooter.hasBall = false;
  shooter.action = 'shoot';
  shooter.actionTimer = 0.52;
  shooter.actionDuration = 0.52;
  shooter.facing = targetHoopX >= shooter.x ? 1 : -1;
  if (shooter.y <= 0.05) {
    shooter.vy = Math.max(shooter.vy, 5.2);
  }

  ball.mode = 'SHOT';
  ball.carrierIndex = -1;
  ball.lastTouchTeam = shooter.team;
  ball.lastTouchIndex = shooter.index;
  ball.targetHoopX = targetHoopX;
  ball.shotWillMake = willMake;
  ball.shotValue = value;
  ball.shotIsGamebreaker = isGamebreaker;
  ball.shotQuality = quality;
  ball.shotTime = 0;
  ball.shotRimChecked = false;
  ball.shotBackboardHit = false;
  ball.shotScored = false;
  ball.isFire = isGamebreaker;

  const sx = shooter.x + shooter.facing * 0.28;
  const sy = shooter.y + 2.38;
  const sz = shooter.z;
  ball.x = sx;
  ball.y = sy;
  ball.z = sz;

  const dist = Math.hypot(targetHoopX - sx, sz);
  const flight = Math.max(0.68, Math.min(1.08, 0.56 + dist * 0.044));
  ball.shotFlightDuration = flight;

  const targetX = willMake ? targetHoopX : targetHoopX + (targetHoopX > 0 ? -0.32 : 0.32);
  const targetZ = willMake ? 0 : (Math.random() > 0.5 ? 0.24 : -0.24);
  const targetY = RIM_Y + 0.06;

  ball.vx = (targetX - sx) / flight;
  ball.vz = (targetZ - sz) / flight;
  ball.vy = (targetY - sy + 0.5 * GRAVITY * flight * flight) / flight;
}

export function setBallLoose(
  ball: BallState,
  players: PlayerState[],
  vx: number,
  vy: number,
  vz: number,
  cooldown = 0.28,
): void {
  if (ball.carrierIndex >= 0 && players[ball.carrierIndex]) {
    players[ball.carrierIndex].hasBall = false;
  }
  ball.carrierIndex = -1;
  ball.mode = 'LOOSE';
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = vz;
  ball.oopCatchWindowOpen = false;
  ball.loosePickupCooldown = cooldown;
  ball.isFire = false;
}

export function updateBall(
  ball: BallState,
  players: PlayerState[],
  dt: number,
  cb: BallCallbacks,
): void {
  if (ball.loosePickupCooldown > 0) {
    ball.loosePickupCooldown = Math.max(0, ball.loosePickupCooldown - dt);
  }

  if (ball.mode === 'HELD' || ball.mode === 'DUNK') {
    const carrier = players[ball.carrierIndex];
    if (!carrier) {
      ball.mode = 'LOOSE';
      return;
    }

    if (ball.mode === 'DUNK') {
      const t = carrier.actionDuration > 0 ? 1 - carrier.actionTimer / carrier.actionDuration : 0;
      const handX = t < 0.65 ? -0.58 + t * 1.05 : 0.38 + (t - 0.65) * 0.9;
      const handY = t < 0.65 ? 2.45 - t * 0.22 : 2.25 - (t - 0.65) * 0.55;
      ball.x = carrier.x + carrier.facing * handX;
      ball.y = carrier.y + handY;
      ball.z = carrier.z + 0.04;
      ball.spin += dt * 16;
      return;
    }

    // Crisp gravity-parabola dribble bounce synced to movement
    const prevPhase = carrier.dribblePhase;
    const speed = Math.hypot(carrier.vx, carrier.vz);
    carrier.dribblePhase += dt * (speed > 0.6 ? 11.2 : 6.8);
    if (
      carrier.y < 0.08 &&
      (carrier.action === 'idle' || carrier.action === 'run') &&
      Math.floor(prevPhase / Math.PI) !== Math.floor(carrier.dribblePhase / Math.PI)
    ) {
      cb.onDribble();
    }

    const u = ((carrier.dribblePhase % Math.PI) + Math.PI) % Math.PI / Math.PI;
    // Gravity parabola: sharp V-snap off the asphalt (u≈0,1), smooth float into palm (u≈0.5)
    const parabola = 1 - Math.pow(2 * u - 1, 2);
    const bounceHeight = speed > 0.6 ? 0.98 : 0.86;
    let handOffsetX = carrier.facing * (speed > 0.6 ? 0.64 : 0.56);
    let handY = BALL_RADIUS + parabola * bounceHeight;

    if (carrier.action === 'trick') {
      const p = carrier.actionDuration > 0 ? 1 - carrier.actionTimer / carrier.actionDuration : 0;
      if (carrier.trickType === 'crossover' || carrier.trickType === 'shamgod') {
        // Low explosive V-dribble crossover sweep across body
        handOffsetX = carrier.facing * (0.64 - Math.sin(p * Math.PI) * 1.18);
        const vu = ((p * 2) % 1);
        handY = BALL_RADIUS + (1 - Math.pow(2 * vu - 1, 2)) * 0.56;
      } else if (carrier.trickType === 'heezay') {
        handOffsetX = carrier.facing * 0.42;
        handY = 2.18 + Math.sin(p * Math.PI) * 0.44;
      } else {
        handOffsetX = carrier.facing * Math.cos(p * Math.PI * 2) * 0.66;
        handY = 0.64 + Math.abs(Math.sin(p * Math.PI * 2)) * 0.34;
      }
    } else if (carrier.action === 'pumpFake' || carrier.action === 'gather') {
      handOffsetX = carrier.facing * 0.5;
      handY = carrier.y + 1.52;
    } else if (carrier.action === 'shoot') {
      handOffsetX = carrier.facing * 0.4;
      handY = carrier.y + 2.48;
    } else if (carrier.y > 0.08) {
      handOffsetX = carrier.facing * 0.48;
      handY = carrier.y + 2.0;
    }

    ball.x = carrier.x + handOffsetX;
    ball.y = handY;
    ball.z = carrier.z + 0.06;
    ball.spin += dt * (speed > 0.6 ? 11.5 : 5.5) * carrier.facing;
    return;
  }

  if (ball.mode === 'PASS' || ball.mode === 'ALLEY_OOP') {
    const target = players[ball.passTargetIndex];
    if (!target) {
      setBallLoose(ball, players, 0, 2, 0, 0.2);
      return;
    }
    ball.passTimer += dt;
    const t = Math.min(1, ball.passTimer / ball.passDuration);
    const isOop = ball.mode === 'ALLEY_OOP';
    const arc = isOop ? Math.sin(t * Math.PI) * 2.15 : Math.sin(t * Math.PI) * 0.45;
    const aimX = isOop ? target.x + (target.team === 0 ? 0.3 : -0.3) : target.x;
    const aimY = isOop ? RIM_Y - 0.15 : target.y + 1.38;

    ball.x = ball.passFromX + (aimX - ball.passFromX) * t;
    ball.z = ball.passFromZ + (target.z - ball.passFromZ) * t;
    ball.y = ball.passFromY + (aimY - ball.passFromY) * t + arc;
    ball.spin += dt * 14;

    if (isOop && t >= 0.5 && t <= 0.98) {
      ball.oopCatchWindowOpen = true;
    }

    if (t >= 1) {
      ball.oopCatchWindowOpen = false;
      cb.onPassCatch(target, isOop);
    }
    return;
  }

  if (ball.mode === 'SHOT') {
    ball.shotTime += dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    ball.vy -= GRAVITY * dt;
    ball.spin -= dt * 14;

    const side: -1 | 1 = ball.targetHoopX >= 0 ? 1 : -1;

    if (!ball.shotRimChecked && ball.shotTime >= ball.shotFlightDuration * 0.94 && ball.vy < 0) {
      ball.shotRimChecked = true;
      if (ball.shotWillMake) {
        ball.shotScored = true;
        ball.x = ball.targetHoopX;
        ball.z = 0;
        ball.vx = 0;
        ball.vz = 0;
        ball.vy = Math.min(-3.6, ball.vy);
        cb.onRimHit(side, 0.35);
        cb.onShotResult(true, ball.shotValue, ball.shotIsGamebreaker, ball.lastTouchTeam, ball.targetHoopX);
      } else {
        // Real rim clang bounce into live rebound!
        ball.shotScored = false;
        cb.onRimHit(side, 1.0);
        cb.onShotResult(false, ball.shotValue, ball.shotIsGamebreaker, ball.lastTouchTeam, ball.targetHoopX);
        ball.mode = 'LOOSE';
        ball.isFire = false;
        ball.vx = -side * (2.6 + Math.random() * 2.8);
        ball.vy = 4.6 + Math.random() * 2.4;
        ball.vz = (Math.random() - 0.5) * 4.4;
        ball.loosePickupCooldown = 0.25;
      }
      return;
    }

    // Backboard bounce guard
    if (!ball.shotBackboardHit && Math.abs(ball.x) >= BACKBOARD_X - BALL_RADIUS) {
      ball.shotBackboardHit = true;
      ball.vx = -ball.vx * 0.5;
    }

    if (ball.y <= BALL_RADIUS) {
      ball.y = BALL_RADIUS;
      ball.vy = Math.abs(ball.vy) * 0.55;
      ball.vx *= 0.72;
      ball.vz *= 0.72;
      ball.mode = 'LOOSE';
      ball.isFire = false;
      cb.onDribble();
    }
    return;
  }

  // LOOSE ball physics + cage wall rebounds + pickup check
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vy -= GRAVITY * dt;
  ball.spin += (ball.vx * 2.2) * dt;

  // Floor bounce
  if (ball.y <= BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    if (Math.abs(ball.vy) > 1.2) {
      ball.vy = Math.abs(ball.vy) * 0.68;
      cb.onDribble();
    } else {
      ball.vy = 0;
    }
    ball.vx *= 0.88;
    ball.vz *= 0.88;
  }

  // Streetball chain-link cage wall bounce (nonstop action!)
  if (ball.x > HALF_LENGTH - BALL_RADIUS) {
    ball.x = HALF_LENGTH - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * 0.72;
  } else if (ball.x < -HALF_LENGTH + BALL_RADIUS) {
    ball.x = -HALF_LENGTH + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * 0.72;
  }
  if (ball.z > HALF_WIDTH - BALL_RADIUS) {
    ball.z = HALF_WIDTH - BALL_RADIUS;
    ball.vz = -Math.abs(ball.vz) * 0.72;
  } else if (ball.z < -HALF_WIDTH + BALL_RADIUS) {
    ball.z = -HALF_WIDTH + BALL_RADIUS;
    ball.vz = Math.abs(ball.vz) * 0.72;
  }

  if (ball.loosePickupCooldown <= 0) {
    let closest: PlayerState | null = null;
    let bestDist = 1.08;
    for (const p of players) {
      if (!p.active || p.action === 'stumble') continue;
      if (ball.y > p.profile.height + 0.85 + p.y) continue;
      const d = Math.hypot(p.x - ball.x, p.z - ball.z);
      if (d < bestDist) {
        bestDist = d;
        closest = p;
      }
    }
    if (closest) {
      cb.onLoosePickup(closest);
    }
  }
}
