import * as THREE from 'three';
import {
  AHEAD_TIMES,
  BACK_TIME,
  type MatchPlay,
  type MatchQuery,
  type MotionClipMeta,
  type MotionMatcher,
  type SampleInfo,
} from '../v3/MotionMatcher';
import type { AvatarV3Instance } from '../v3/AvatarV3';
import {
  OFF,
  POSE_SPATIAL_N,
  RIG_LEN,
  type SolvedFrames,
  createFrameArray,
  createPose,
  queryForearm,
  solveRigPose,
} from '../v3/RigV3';
import { BALL_R, type PlayerV4, RIM_X, RIM_Y, RIM_Z } from './typesV4';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function ss(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}
function actProg(p: PlayerV4): number {
  return p.actionDuration > 0 ? clamp01(1 - p.actionTimer / p.actionDuration) : 0.5;
}

function decayInertial(off: Float32Array, offV: Float32Array, dt: number, halfLife: number): void {
  const w = (2 * Math.LN2) / Math.max(0.03, halfLife);
  const e = Math.exp(-w * dt);
  for (let i = 0; i < POSE_SPATIAL_N; i++) {
    const x0 = off[i];
    const v0 = offV[i];
    const j1 = v0 + x0 * w;
    off[i] = (x0 + j1 * dt) * e;
    offV[i] = (v0 - j1 * w * dt) * e;
  }
}

interface FootLock {
  locked: boolean;
  wx: number;
  wz: number;
  ox: number;
  oz: number;
}

export interface AnimOutV4 {
  handBallWorld: THREE.Vector3 | null;
  headWorld: THREE.Vector3;
  footLWorld: THREE.Vector3;
  footRWorld: THREE.Vector3;
}

const _foreTmp = new Float32Array(6);
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _matW = new THREE.Matrix4();

/**
 * True-3D Half-Court Motion-Matching Animator (72 CMU clips, normal & mirrored):
 * - Full 360-degree natural human facing (zero 2D-side-scroller assumptions)
 * - Critically-damped inertialized clip blending
 * - World-space IK foot-locking (zero ice-skating)
 * - Authentic palm/finger ball grip on dribbles, gathers, shots, passes & 6 dunk styles
 * - Dynamic Rim-Hang pose gripping the orange rim while legs swing under the basket!
 */
export class AnimatorV4 {
  readonly avatar: AvatarV3Instance;
  readonly frames: SolvedFrames = createFrameArray();

  private curPose = createPose();
  private srcPose = new Float32Array(POSE_SPATIAL_N);
  private prevSrcPose = new Float32Array(POSE_SPATIAL_N);
  private nextPose = new Float32Array(POSE_SPATIAL_N);
  private off = new Float32Array(POSE_SPATIAL_N);
  private offV = new Float32Array(POSE_SPATIAL_N);
  private prevPose = createPose();
  private info: SampleInfo = { x: 0, z: 0, yaw: 0, air: 0, L: 0, R: 0 };

  private play: MatchPlay | null = null;
  private matchCooldown = 0;
  private lastAction = '';
  private yaw = Math.PI;
  private vxSmooth = 0;
  private vzSmooth = 0;
  private fresh = true;
  private trail: Array<{ t: number; x: number; z: number }> = [];
  private simClock = 0;
  private feet: [FootLock, FootLock] = [
    { locked: false, wx: 0, wz: 0, ox: 0, oz: 0 },
    { locked: false, wx: 0, wz: 0, ox: 0, oz: 0 },
  ];

  private query: MatchQuery = {
    p: new Float32Array(POSE_SPATIAL_N),
    fv: new Float32Array(6),
    v: [0, 0],
    back: [0, 0],
    path: new Float32Array(6),
    turn: [0, 0, 0],
    low: 0.94,
  };

  constructor(avatar: AvatarV3Instance, initYaw = Math.PI) {
    this.avatar = avatar;
    this.yaw = initYaw;
  }

  snap(): void {
    this.fresh = true;
    this.play = null;
    this.off.fill(0);
    this.offV.fill(0);
    this.feet[0].locked = false;
    this.feet[1].locked = false;
  }

  private switchClip(mm: MotionMatcher, next: MatchPlay, dt: number): void {
    const prev = this.play;
    if (prev && prev.c === next.c && prev.mir === next.mir && Math.abs(prev.t - next.t) < 0.08) return;
    mm.sample(next.c, next.t, next.mir, this.nextPose);
    for (let i = 0; i < POSE_SPATIAL_N; i++) {
      const curVal = this.srcPose[i] + this.off[i];
      const curVel = (this.srcPose[i] - this.prevSrcPose[i]) / Math.max(0.008, dt) + this.offV[i];
      this.off[i] = curVal - this.nextPose[i];
      this.offV[i] = clamp(curVel, -12, 12);
    }
    this.play = { c: next.c, t: next.t, mir: next.mir };
    this.srcPose.set(this.nextPose);
    this.prevSrcPose.set(this.nextPose);
  }

  private gripHand(
    side: 'L' | 'R',
    bx: number,
    by: number,
    bz: number,
    nx: number,
    ny: number,
    nz: number,
    curl = 0.48,
    spread = 0.72,
  ): void {
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    const S = this.avatar.size;
    const rBall = BALL_R / S;
    const palmOff = 0.04;
    const pelX = this.curPose[OFF.pel];
    const pelY = this.curPose[OFF.pel + 1];
    const pelZ = this.curPose[OFF.pel + 2];

    const sideIdx: 0 | 1 = side === 'L' ? 0 : 1;
    const W = this.avatar.rig.S || this.avatar.rig.W || 1;
    const tOff = OFF[`a${side}t` as 'aLt' | 'aRt'];
    this.curPose[tOff] = bx - nx * rBall - pelX;
    this.curPose[tOff + 1] = by - ny * rBall - pelY;
    this.curPose[tOff + 2] = bz - nz * rBall - pelZ;

    queryForearm(this.curPose, sideIdx, W, _foreTmp);
    const dot = _foreTmp[0] * nx + _foreTmp[1] * ny + _foreTmp[2] * nz;
    let dx = _foreTmp[0] - nx * dot;
    let dy = _foreTmp[1] - ny * dot;
    let dz = _foreTmp[2] - nz * dot;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl;
    dy /= dl;
    dz /= dl;

    this.curPose[tOff] = bx - nx * rBall - dx * palmOff - pelX;
    this.curPose[tOff + 1] = by - ny * rBall - dy * palmOff - pelY;
    this.curPose[tOff + 2] = bz - nz * rBall - dz * palmOff - pelZ;

    const nOff = OFF[`a${side}n` as 'aLn' | 'aRn'];
    const dOff = OFF[`a${side}d` as 'aLd' | 'aRd'];
    this.curPose[nOff] = nx;
    this.curPose[nOff + 1] = ny;
    this.curPose[nOff + 2] = nz;
    this.curPose[dOff] = dx;
    this.curPose[dOff + 1] = dy;
    this.curPose[dOff + 2] = dz;
    this.curPose[OFF.curl + sideIdx] = curl;
    this.curPose[OFF.spr + sideIdx] = spread;
  }

  step(
    p: PlayerV4,
    dt: number,
    time: number,
    tightDefense: boolean,
    mm: MotionMatcher,
    ballWorld: THREE.Vector3,
  ): AnimOutV4 {
    const safeDt = Math.min(0.05, Math.max(0.004, dt));
    this.simClock += safeDt;

    const vAlpha = 1 - Math.exp(-safeDt * 12);
    this.vxSmooth = lerp(this.vxSmooth, p.vx, vAlpha);
    this.vzSmooth = lerp(this.vzSmooth, p.vz, vAlpha);
    const spd = Math.hypot(this.vxSmooth, this.vzSmooth);

    if (this.fresh) {
      this.trail = [{ t: this.simClock, x: p.x, z: p.z }];
      this.vxSmooth = p.vx;
      this.vzSmooth = p.vz;
    } else {
      this.trail.push({ t: this.simClock, x: p.x, z: p.z });
      while (this.trail.length > 2 && this.simClock - this.trail[0].t > 0.45) this.trail.shift();
    }

    const isAir =
      p.action === 'dunk' ||
      p.action === 'hang' ||
      p.action === 'shoot' ||
      p.action === 'gather' ||
      p.action === 'pumpFake' ||
      p.action === 'block';

    let targetYaw = p.facingYaw;
    let extraSpin = 0;

    if (p.action === 'dunk') {
      const u = p.dunkScored ? Math.max(0.76, actProg(p)) : actProg(p);
      targetYaw = Math.atan2(RIM_X - p.x, RIM_Z - p.z);
      if (p.dunkKind === 'spin360') extraSpin = ss(0.1, 0.72, u) * Math.PI * 2;
    } else if (p.action === 'hang') {
      targetYaw = Math.atan2(RIM_X - p.x, RIM_Z - p.z);
    } else if (p.action === 'shoot' || p.action === 'gather' || p.action === 'pumpFake') {
      targetYaw = Math.atan2(RIM_X - p.x, RIM_Z - p.z);
    } else if (tightDefense && !p.hasBall) {
      targetYaw = Math.atan2(ballWorld.x - p.x, ballWorld.z - p.z);
    } else if (spd > 0.42 && !isAir) {
      targetYaw = Math.atan2(this.vxSmooth, this.vzSmooth);
    } else if (!p.hasBall) {
      targetYaw = Math.atan2(ballWorld.x - p.x, ballWorld.z - p.z);
    } else {
      targetYaw = Math.atan2(RIM_X - p.x, RIM_Z - p.z);
    }

    if (this.fresh) {
      this.yaw = targetYaw;
    } else {
      const rate = isAir ? 15 : tightDefense ? 12 : 10;
      const diff = wrapAngle(targetYaw - this.yaw);
      this.yaw = wrapAngle(this.yaw + diff * (1 - Math.exp(-safeDt * rate)));
    }
    const renderYaw = this.yaw + extraSpin;

    this.prevSrcPose.set(this.srcPose);
    let discreteClip: MotionClipMeta | null = null;
    let discreteTime = 0;
    let discreteMir: 0 | 1 = 0;
    let useFootLock = false;
    let attach: 'none' | 'dribble' | 'gather' | 'shot' | 'dunk_1h' | 'dunk_2h' = 'none';
    const leftHanded = p.x < -0.5;

    if (p.action === 'dunk') {
      const u = p.dunkScored ? Math.max(0.76, actProg(p)) : actProg(p);
      const is2H = p.dunkKind === 'twoHand' || p.dunkKind === 'gamebreaker';
      const cname = p.dunkKind === 'betweenLegs' ? 'tuck' : is2H ? 'leap' : 'soar';
      discreteClip = mm.clips[cname] || mm.clips['layup'] || mm.clipList[0];
      discreteMir = leftHanded ? 1 : 0;
      discreteTime = lerp(0.05, Math.max(0.1, discreteClip.len - 0.05), u);
      attach = is2H ? 'dunk_2h' : 'dunk_1h';
    } else if (p.action === 'hang') {
      const u = actProg(p);
      discreteClip = mm.clips['swing'] || mm.clips['soar'] || mm.clipList[0];
      discreteTime = lerp(0.1, Math.min(0.8, discreteClip.len - 0.05), u);
    } else if (p.action === 'gather' || p.action === 'pumpFake' || p.action === 'shoot') {
      discreteClip = mm.clips['jumper'] || mm.clipList[0];
      discreteMir = leftHanded ? 1 : 0;
      if (p.action === 'gather') {
        discreteTime = lerp(0.25, 0.92, clamp01(p.shotCharge));
        attach = 'gather';
      } else if (p.action === 'pumpFake') {
        discreteTime = lerp(0.35, 0.95, Math.sin(actProg(p) * Math.PI));
        attach = 'gather';
      } else {
        const u = actProg(p);
        discreteTime = lerp(0.95, Math.min(discreteClip.len, 2.05), u);
        attach = u < 0.24 ? 'shot' : 'none';
      }
    } else if (p.action === 'block') {
      discreteClip = mm.clips['twoFoot'] || mm.clips['soar'] || mm.clipList[0];
      discreteTime = lerp(0.05, discreteClip.len - 0.04, actProg(p));
    } else if (p.action === 'trick') {
      const cname = p.trickKind === 'spin' ? (leftHanded ? 'spinL' : 'spin') : 'run18';
      discreteClip = mm.clips[cname] || mm.clips['free'] || mm.clipList[0];
      discreteMir = leftHanded && cname !== 'spinL' ? 1 : 0;
      discreteTime = lerp(0.05, Math.min(1.1, discreteClip.len - 0.05), actProg(p));
      attach = 'dribble';
      useFootLock = true;
    } else if (p.action === 'stumble') {
      discreteClip = mm.clips['stagger'] || mm.clips['slip'] || mm.clipList[0];
      discreteMir = (p.index % 2) as 0 | 1;
      discreteTime = lerp(0.05, Math.min(1.3, discreteClip.len - 0.05), clamp01(1 - p.stumbleTimer / 1.15));
      useFootLock = true;
    } else if (p.action === 'celebrate') {
      discreteClip = mm.clips['soar'] || mm.clips['wait1'] || mm.clipList[0];
      discreteTime = (time * 0.85 + p.index) % Math.max(0.4, discreteClip.len);
    }

    if (discreteClip) {
      if (this.lastAction !== p.action || this.fresh || !this.play || this.play.c !== discreteClip) {
        this.switchClip(mm, { c: discreteClip, t: discreteTime, mir: discreteMir }, safeDt);
      }
      this.play!.t = discreteTime;
      this.play!.mir = discreteMir;
      mm.sample(discreteClip, discreteTime, discreteMir, this.srcPose, this.info);
    } else {
      useFootLock = p.y <= 0.06;
      attach = p.hasBall ? 'dribble' : 'none';
      let tags = 'i';
      let hand = 0;
      let desiredLow = 0.98;
      if (tightDefense && !p.hasBall && p.y <= 0.06) {
        tags = 'g';
        desiredLow = 0.81;
      } else if (p.hasBall) {
        hand = p.x >= 0 ? -1 : 1;
        tags = spd < 2.0 ? 'd' : 'b';
        desiredLow = spd < 2.0 ? 0.89 : 0.85;
      } else if (spd >= 2.2) {
        tags = 'r';
        desiredLow = 0.92;
      } else if (spd >= 0.35) {
        tags = 'w';
        desiredLow = 0.96;
      }

      if (this.play) {
        const rate = p.hasBall && spd > 3.5 ? clamp(spd / 3.7, 0.9, 1.35) : 1.0;
        this.play.t += safeDt * rate;
      }

      this.matchCooldown -= safeDt;
      const needMatch =
        this.fresh ||
        !this.play ||
        !mm.fits(this.play, tags, hand) ||
        this.play.t >= this.play.c.len - 0.16 ||
        this.matchCooldown <= 0;

      if (needMatch) {
        this.matchCooldown = 0.11;
        const cy = Math.cos(this.yaw);
        const sy = Math.sin(this.yaw);
        const toLoc = (wx: number, wz: number): [number, number] => [
          wx * cy - wz * sy,
          wx * sy + wz * cy,
        ];
        for (let i = 0; i < POSE_SPATIAL_N; i++) {
          this.query.p[i] = this.fresh ? this.curPose[i] : this.srcPose[i] + this.off[i];
        }
        for (let fi = 0; fi < 2; fi++) {
          const fo = fi === 0 ? OFF.lLt : OFF.lRt;
          for (let j = 0; j < 3; j++) {
            this.query.fv[fi * 3 + j] = (this.curPose[fo + j] - this.prevPose[fo + j]) / safeDt;
          }
        }
        const [lvx, lvz] = toLoc(this.vxSmooth, this.vzSmooth);
        this.query.v[0] = lvx;
        this.query.v[1] = lvz;

        let bx = p.x - this.vxSmooth * BACK_TIME;
        let bz = p.z - this.vzSmooth * BACK_TIME;
        for (let i = this.trail.length - 1; i >= 0; i--) {
          if (this.simClock - this.trail[i].t >= BACK_TIME) {
            bx = this.trail[i].x;
            bz = this.trail[i].z;
            break;
          }
        }
        const [lbx, lbz] = toLoc(bx - p.x, bz - p.z);
        this.query.back[0] = lbx;
        this.query.back[1] = lbz;

        const turnRem = wrapAngle(targetYaw - this.yaw);
        for (let i = 0; i < 3; i++) {
          const dtA = AHEAD_TIMES[i];
          const [pxA, pzA] = toLoc(this.vxSmooth * dtA, this.vzSmooth * dtA);
          this.query.path[i * 2] = pxA;
          this.query.path[i * 2 + 1] = pzA;
          this.query.turn[i] = turnRem * (1 - Math.exp(-dtA * 5));
        }
        this.query.low = desiredLow;

        const m = mm.match(this.query, tags, hand, this.play);
        if (m) {
          const force = !this.play || !mm.fits(this.play, tags, hand) || this.play.t >= this.play.c.len - 0.18;
          if (force || m.cost < m.own * 0.78 - 0.12) this.switchClip(mm, m, safeDt);
        }
      }
      if (this.play) mm.sample(this.play.c, this.play.t, this.play.mir, this.srcPose, this.info);
    }

    this.lastAction = p.action;
    decayInertial(this.off, this.offV, safeDt, 0.12);
    this.prevPose.set(this.curPose);
    for (let i = 0; i < POSE_SPATIAL_N; i++) this.curPose[i] = this.srcPose[i] + this.off[i];
    this.curPose[OFF.curl] = 0.36;
    this.curPose[OFF.curl + 1] = 0.36;
    this.curPose[OFF.spr] = 0.52;
    this.curPose[OFF.spr + 1] = 0.52;

    const S = this.avatar.size;
    const visY =
      p.action === 'hang'
        ? Math.max(0.85, RIM_Y - 2.08 * S)
        : p.action === 'dunk'
          ? Math.min(1.52, p.y * 0.56)
          : Math.min(1.25, p.y * 0.74);

    // Dynamic rim-hang body pendulum swing!
    const hangSwing = p.action === 'hang' ? Math.sin(actProg(p) * Math.PI * 1.35) * 0.28 : 0;
    this.avatar.container.position.set(p.x, visY, p.z);
    this.avatar.container.rotation.set(hangSwing, renderYaw, 0);

    // World-space IK foot-locking
    const cyR = Math.cos(renderYaw);
    const syR = Math.sin(renderYaw);
    for (const fi of [0, 1] as const) {
      const f = this.feet[fi];
      const fOff = fi === 0 ? OFF.lLt : OFF.lRt;
      const lx = this.curPose[fOff] * S;
      const lz = this.curPose[fOff + 2] * S;
      const wx = p.x + lx * cyR + lz * syR;
      const wz = p.z - lx * syR + lz * cyR;
      const down = useFootLock && (fi === 0 ? this.info.L === 1 : this.info.R === 1);

      if (down && !this.fresh) {
        if (!f.locked) {
          f.locked = true;
          f.wx = wx;
          f.wz = wz;
        }
        const dxW = f.wx - wx;
        const dzW = f.wz - wz;
        const dist = Math.hypot(dxW, dzW);
        if (dist > 0.34) {
          f.wx = wx + (dxW / dist) * 0.34;
          f.wz = wz + (dzW / dist) * 0.34;
        }
        const tx = ((f.wx - wx) * cyR - (f.wz - wz) * syR) / S;
        const tz = ((f.wx - wx) * syR + (f.wz - wz) * cyR) / S;
        f.ox = lerp(f.ox, tx, 1 - Math.exp(-safeDt * 24));
        f.oz = lerp(f.oz, tz, 1 - Math.exp(-safeDt * 24));
      } else {
        f.locked = false;
        const rel = 1 - Math.exp(-safeDt * 18);
        f.ox = lerp(f.ox, 0, rel);
        f.oz = lerp(f.oz, 0, rel);
      }

      this.curPose[fOff] += f.ox;
      this.curPose[fOff + 2] += f.oz;
      if (useFootLock && down) {
        this.curPose[fOff + 1] = Math.max(RIG_LEN.ankle * 0.96, Math.min(RIG_LEN.ankle * 1.14, this.curPose[fOff + 1]));
      }
    }

    let handBallWorld: THREE.Vector3 | null = null;
    if (p.action === 'hang') {
      // Both hands clamp cleanly onto the steel rim while legs tuck & swing!
      this.curPose[OFF.aLt] = 0.16;
      this.curPose[OFF.aLt + 1] = 1.08;
      this.curPose[OFF.aLt + 2] = 0.14;
      this.curPose[OFF.aRt] = -0.16;
      this.curPose[OFF.aRt + 1] = 1.08;
      this.curPose[OFF.aRt + 2] = 0.14;
      this.curPose[OFF.curl] = 0.92;
      this.curPose[OFF.curl + 1] = 0.92;
      solveRigPose(this.curPose, this.avatar.rig, this.frames);
      this.avatar.applyFrames(this.frames);
      this.avatar.container.updateMatrixWorld(true);
    } else if (p.hasBall && (attach === 'dunk_1h' || attach === 'dunk_2h')) {
      const u = p.dunkScored ? Math.max(0.76, actProg(p)) : actProg(p);
      const dunkSide: 'L' | 'R' = leftHanded ? 'L' : 'R';
      const offSide: 'L' | 'R' = dunkSide === 'L' ? 'R' : 'L';
      const sgn = dunkSide === 'L' ? 1 : -1;
      const slam = ss(0.55, 0.82, u);
      const cock = ss(0.08, 0.48, u) * (1 - ss(0.52, 0.72, u));
      let bx = sgn * 0.15;
      let by = 2.0;
      let bz = 0.28;

      if (attach === 'dunk_2h') {
        bx = 0;
        by = lerp(1.94, 2.06, cock) - slam * 0.22;
        bz = lerp(-0.22, 0.46, ss(0.42, 0.76, u));
        this.curPose[OFF.aLp] = 0.42;
        this.curPose[OFF.aLp + 1] = 0.36;
        this.curPose[OFF.aLp + 2] = 0.42;
        this.curPose[OFF.aRp] = -0.42;
        this.curPose[OFF.aRp + 1] = 0.36;
        this.curPose[OFF.aRp + 2] = 0.42;
        this.gripHand('L', bx + 0.08, by, bz, -1, 0, 0.1, 0.58, 0.85);
        this.gripHand('R', bx - 0.08, by, bz, 1, 0, 0.1, 0.58, 0.85);
      } else {
        const dPole = dunkSide === 'L' ? OFF.aLp : OFF.aRp;
        this.curPose[dPole] = sgn * 0.32;
        this.curPose[dPole + 1] = 0.34;
        this.curPose[dPole + 2] = 0.52;
        const oT = offSide === 'L' ? OFF.aLt : OFF.aRt;
        const oP = offSide === 'L' ? OFF.aLp : OFF.aRp;
        this.curPose[oT] = -sgn * 0.38;
        this.curPose[oT + 1] = 0.12 - slam * 0.14;
        this.curPose[oT + 2] = -0.18;
        this.curPose[oP] = -sgn * 0.45;
        this.curPose[oP + 1] = 0.05;
        this.curPose[oP + 2] = -0.35;

        if (p.dunkKind === 'windmill' || p.dunkKind === 'spin360') {
          const ang = lerp(-0.75, Math.PI * 1.48, ss(0.06, 0.76, u));
          bx = sgn * (0.22 + Math.sin(u * Math.PI) * 0.1);
          by = 1.48 + Math.sin(ang) * 0.58 + slam * 0.12;
          bz = 0.08 + Math.cos(ang) * 0.52 + slam * 0.3;
          this.gripHand(dunkSide, bx, by, bz, -sgn * 0.25, -0.85, 0.35, 0.56, 0.85);
        } else if (p.dunkKind === 'betweenLegs') {
          const under = ss(0.18, 0.42, u) * (1 - ss(0.46, 0.66, u));
          bx = sgn * lerp(0.16, 0.02, under);
          by = lerp(2.02, 0.86, under) - slam * 0.18;
          bz = lerp(0.42, 0.22, under);
          this.gripHand(dunkSide, bx, by, bz, -sgn * 0.2, -0.88, 0.3, 0.56, 0.85);
        } else {
          bx = sgn * 0.15;
          by = lerp(2.0, 2.1, cock) - slam * 0.22;
          bz = lerp(-0.32, 0.48, slam);
          this.gripHand(dunkSide, bx, by, bz, -sgn * 0.18, -0.85, 0.38, 0.56, 0.85);
        }
      }

      solveRigPose(this.curPose, this.avatar.rig, this.frames);
      this.avatar.applyFrames(this.frames);
      this.avatar.container.updateMatrixWorld(true);
      _v1.set(bx * S, by * S, bz * S).applyMatrix4(this.avatar.container.matrixWorld);
      handBallWorld = _v1.clone();
    } else if (p.action === 'pass' || p.action === 'shove') {
      const u = actProg(p);
      const bz = lerp(0.32, 0.68, Math.sin(u * Math.PI));
      const by = 1.24;
      if (p.action === 'shove') {
        this.gripHand('L', 0.22, by, bz, 0, 0, 1, 0.15, 0.8);
        this.gripHand('R', -0.22, by, bz, 0, 0, 1, 0.15, 0.8);
      } else if (u < 0.42 && p.hasBall) {
        this.gripHand('L', 0.08, by, bz, -1, 0, 0.1, 0.45, 0.75);
        this.gripHand('R', -0.08, by, bz, 1, 0, 0.1, 0.45, 0.75);
      }
      solveRigPose(this.curPose, this.avatar.rig, this.frames);
      this.avatar.applyFrames(this.frames);
      this.avatar.container.updateMatrixWorld(true);
      if (p.hasBall && p.action !== 'shove') {
        _v1.set(0, by * S, bz * S).applyMatrix4(this.avatar.container.matrixWorld);
        handBallWorld = _v1.clone();
      }
    } else {
      solveRigPose(this.curPose, this.avatar.rig, this.frames);
      this.avatar.applyFrames(this.frames);
      this.avatar.container.updateMatrixWorld(true);

      if (p.hasBall && this.frames.joints) {
        _matW.copy(this.avatar.bodyGroup.matrixWorld);
        if (attach === 'gather') {
          _v1.copy(this.frames.joints.handL).lerp(this.frames.joints.handR, 0.5).applyMatrix4(_matW);
          _v1.y += 0.06;
          handBallWorld = _v1.clone();
        } else if (attach === 'shot') {
          const j = leftHanded ? this.frames.joints.handL : this.frames.joints.handR;
          _v1.copy(j).applyMatrix4(_matW);
          _v1.y += 0.09;
          handBallWorld = _v1.clone();
        } else if (attach === 'dribble') {
          const useLeft = this.play && this.play.c.hand ? this.play.c.hand * (this.play.mir ? -1 : 1) > 0 : leftHanded;
          const j = useLeft ? this.frames.joints.handL : this.frames.joints.handR;
          _v1.copy(j).applyMatrix4(_matW);
          const u = (((p.dribblePhase % Math.PI) + Math.PI) % Math.PI) / Math.PI;
          const arc = Math.pow(Math.sin(u * Math.PI), 0.72);
          const topY = Math.max(BALL_R + 0.04, _v1.y - BALL_R - 0.01);
          handBallWorld = new THREE.Vector3(
            _v1.x + Math.sin(renderYaw) * 0.05,
            lerp(BALL_R, topY, arc),
            _v1.z + Math.cos(renderYaw) * 0.05,
          );
        }
      }
    }

    this.fresh = false;
    _matW.copy(this.avatar.bodyGroup.matrixWorld);
    const headWorld = _v2.set(0, 1.78 * S, 0);
    const footLWorld = _v3.set(p.x - 0.14, p.y, p.z);
    const footRWorld = _v4.set(p.x + 0.14, p.y, p.z);
    if (this.frames.joints) {
      headWorld.copy(this.frames.joints.head).applyMatrix4(_matW);
      footLWorld.copy(this.frames.joints.footL).applyMatrix4(_matW);
      footRWorld.copy(this.frames.joints.footR).applyMatrix4(_matW);
    }

    return {
      handBallWorld,
      headWorld: headWorld.clone(),
      footLWorld: footLWorld.clone(),
      footRWorld: footRWorld.clone(),
    };
  }
}
