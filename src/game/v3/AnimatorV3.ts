import * as THREE from 'three';
import { BALL_RADIUS, PlayerState } from '../types';
import type { AvatarV3Instance } from './AvatarV3';
import {
  AHEAD_TIMES,
  BACK_TIME,
  type MatchPlay,
  type MatchQuery,
  type MotionClipMeta,
  type MotionMatcher,
  type SampleInfo,
} from './MotionMatcher';
import {
  OFF,
  POSE_SIZE,
  POSE_SPATIAL_N,
  RIG_LEN,
  type SolvedFrames,
  createFrameArray,
  createPose,
  queryForearm,
  solveRigPose,
} from './RigV3';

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
function actionProgress(p: PlayerState): number {
  if (p.actionDuration <= 0) return 0.5;
  return clamp01(1 - p.actionTimer / p.actionDuration);
}

/** Critically-damped spring decay for glitch-free inertialized pose transitions */
function decayInertial(
  off: Float32Array,
  offV: Float32Array,
  dt: number,
  halfLife: number,
): void {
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

interface FootLockState {
  locked: boolean;
  wx: number;
  wz: number;
  ox: number;
  oz: number;
}

export interface AnimatorV3Output {
  handBallWorldPos: THREE.Vector3 | null;
  headWorldPos: THREE.Vector3;
}

const _foreTmp = new Float32Array(6);
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _matWorld = new THREE.Matrix4();

/**
 * Full-3D Streetball Animator combining:
 * - Trajectory Motion Matching across 72 CMU clips (normal & mirrored)
 * - Critically-damped inertialized blending (zero snaps, zero reverse moonwalking)
 * - World-space IK foot-locking (zero ice-skating)
 * - Exact palm/finger grip around the 3D basketball
 * - Real soaring CMU leaps + 8 signature NBA Street aerial dunks
 */
export class AnimatorV3 {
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
  private yaw = 0;
  private vxSmooth = 0;
  private vzSmooth = 0;
  private fresh = true;
  private trail: Array<{ t: number; x: number; z: number }> = [];
  private simClock = 0;

  private feet: [FootLockState, FootLockState] = [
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

  constructor(avatar: AvatarV3Instance, initialYaw: number) {
    this.avatar = avatar;
    this.yaw = initialYaw;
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
    if (prev && prev.c === next.c && prev.mir === next.mir && Math.abs(prev.t - next.t) < 0.08) {
      return;
    }
    // Capture current pose + velocity before jumping into the new clip so inertialization bridges seamlessly!
    const eps = 1 / 60;
    mm.sample(next.c, next.t, next.mir, this.nextPose);
    for (let i = 0; i < POSE_SPATIAL_N; i++) {
      const curVal = this.srcPose[i] + this.off[i];
      const curVel = (this.srcPose[i] - this.prevSrcPose[i]) / Math.max(0.008, dt) + this.offV[i];
      this.off[i] = curVal - this.nextPose[i];
      this.offV[i] = clamp(curVel, -12, 12);
    }
    void eps;
    this.play = { c: next.c, t: next.t, mir: next.mir };
    this.srcPose.set(this.nextPose);
    this.prevSrcPose.set(this.nextPose);
  }

  private pickTagsAndHand(
    p: PlayerState,
    spd: number,
    tightDefense: boolean,
  ): { tags: string; hand: number; desiredLow: number } {
    if (tightDefense && !p.hasBall && p.y <= 0.06) {
      return { tags: 'g', hand: 0, desiredLow: 0.82 };
    }
    if (p.hasBall) {
      const hand = p.facing >= 0 ? -1 : 1; // outside/camera-facing hand
      if (spd < 2.15) return { tags: 'd', hand, desiredLow: 0.9 };
      return { tags: 'b', hand: 0, desiredLow: 0.86 };
    }
    if (spd >= 2.2) return { tags: 'r', hand: 0, desiredLow: 0.92 };
    if (spd >= 0.35) return { tags: 'w', hand: 0, desiredLow: 0.96 };
    return { tags: 'i', hand: 0, desiredLow: 0.98 };
  }

  /** Places hand palm + fingers cleanly around a local-space basketball position */
  private gripHandOnBall(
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
    const rBall = BALL_RADIUS / S;
    const palmOff = 0.042;
    const pelX = this.curPose[OFF.pel];
    const pelY = this.curPose[OFF.pel + 1];
    const pelZ = this.curPose[OFF.pel + 2];

    const sideIdx: 0 | 1 = side === 'L' ? 0 : 1;
    const W = this.avatar.rig.S || this.avatar.rig.W || 1;
    // Estimate natural finger direction along forearm projected orthogonal to palm normal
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
    p: PlayerState,
    dt: number,
    time: number,
    tightDefense: boolean,
    mm: MotionMatcher,
    ballTargetWorld: THREE.Vector3 | null,
    hoopLookX: number,
  ): AnimatorV3Output {
    const safeDt = Math.min(0.05, Math.max(0.004, dt));
    this.simClock += safeDt;

    // 1. Track smoothed velocity & short position history for trajectory matching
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
      while (this.trail.length > 2 && this.simClock - this.trail[0].t > 0.45) {
        this.trail.shift();
      }
    }

    // 2. Full 360-degree natural human facing yaw (real 3D heads let players turn freely in every direction!)
    const isAir =
      p.action === 'dunk' ||
      p.action === 'oopCatch' ||
      p.action === 'shoot' ||
      p.action === 'gather' ||
      p.action === 'pumpFake' ||
      p.action === 'block';

    let targetYaw = this.yaw;
    let extraSpinYaw = 0;
    let pitchFlipX = 0;

    if (p.action === 'dunk' || p.action === 'oopCatch') {
      const u = p.dunkScored ? Math.max(0.76, actionProgress(p)) : actionProgress(p);
      targetYaw = Math.atan2(p.dunkTargetHoopX - p.x, 0 - p.z);
      if (p.dunkStyle === 'spin360') {
        extraSpinYaw = p.facing * ss(0.1, 0.74, u) * Math.PI * 2;
      } else if (p.dunkStyle === 'frontFlip') {
        pitchFlipX = ss(0.12, 0.74, u) * Math.PI * 2;
      }
    } else if (p.action === 'shoot' || p.action === 'gather' || p.action === 'pumpFake') {
      targetYaw = Math.atan2(hoopLookX - p.x, 0 - p.z);
    } else if (tightDefense && !p.hasBall && ballTargetWorld) {
      targetYaw = Math.atan2(ballTargetWorld.x - p.x, ballTargetWorld.z - p.z);
    } else if (spd > 0.42 && !isAir) {
      // Face the EXACT direction of travel — zero sideways ice-skating!
      targetYaw = Math.atan2(this.vxSmooth, this.vzSmooth);
    } else if (ballTargetWorld && !p.hasBall) {
      targetYaw = Math.atan2(ballTargetWorld.x - p.x, ballTargetWorld.z - p.z);
    } else {
      targetYaw = Math.atan2(hoopLookX - p.x, 0 - p.z);
    }

    if (this.fresh) {
      this.yaw = targetYaw;
    } else {
      const turnRate = isAir ? 15 : tightDefense ? 12 : 10;
      const diff = wrapAngle(targetYaw - this.yaw);
      this.yaw = wrapAngle(this.yaw + diff * (1 - Math.exp(-safeDt * turnRate)));
    }
    const renderYaw = this.yaw + extraSpinYaw;

    // 3. Choose discrete one-shot CMU action OR continuous Trajectory Motion Matching!
    this.prevSrcPose.set(this.srcPose);
    let discreteClip: MotionClipMeta | null = null;
    let discreteTime = 0;
    let discreteMir: 0 | 1 = 0;
    let useFootLock = false;
    let dunkStyleMode: string | null = null;
    let ballAttachMode: 'none' | 'dribble' | 'gather' | 'shot' | 'dunk_1h' | 'dunk_2h' = 'none';

    const leftHanded = p.facing < 0;

    if (p.action === 'dunk' || p.action === 'oopCatch') {
      const u = p.dunkScored ? Math.max(0.76, actionProgress(p)) : actionProgress(p);
      dunkStyleMode = p.dunkStyle || 'tomahawk';
      const isTwoHand =
        dunkStyleMode === 'backboardShatter' || dunkStyleMode === 'gamebreaker' || dunkStyleMode === 'selfOop';
      // Real soaring athletic CMU leaps (127_25 soar / 127_27 tuck / 49_05 leap / 124_06 layup)!
      const clipName =
        dunkStyleMode === 'betweenLegs'
          ? 'tuck'
          : isTwoHand
            ? 'leap'
            : dunkStyleMode === 'windmill' || dunkStyleMode === 'spin360'
              ? 'soar'
              : 'soar';
      discreteClip = mm.clips[clipName] || mm.clips['layup'] || mm.clipList[0];
      discreteMir = leftHanded ? 1 : 0;
      discreteTime = lerp(0.05, Math.max(0.1, discreteClip.len - 0.05), u);
      ballAttachMode = isTwoHand ? 'dunk_2h' : 'dunk_1h';
    } else if (p.action === 'gather' || p.action === 'pumpFake' || p.action === 'shoot') {
      discreteClip = mm.clips['jumper'] || mm.clipList[0];
      discreteMir = leftHanded ? 1 : 0;
      if (p.action === 'gather') {
        discreteTime = lerp(0.25, 0.92, clamp01(p.shotCharge));
        ballAttachMode = 'gather';
      } else if (p.action === 'pumpFake') {
        const u = actionProgress(p);
        discreteTime = lerp(0.35, 0.95, Math.sin(u * Math.PI));
        ballAttachMode = 'gather';
      } else {
        const u = actionProgress(p);
        discreteTime = lerp(0.95, Math.min(discreteClip.len, 2.05), u);
        ballAttachMode = u < 0.24 ? 'shot' : 'none';
      }
    } else if (p.action === 'block') {
      const u = actionProgress(p);
      discreteClip = mm.clips['twoFoot'] || mm.clips['soar'] || mm.clipList[0];
      discreteMir = leftHanded ? 1 : 0;
      discreteTime = lerp(0.05, discreteClip.len - 0.04, u);
    } else if (p.action === 'trick') {
      const u = actionProgress(p);
      const clipName = p.trickType === 'spin' ? (leftHanded ? 'spinL' : 'spin') : 'run18';
      discreteClip = mm.clips[clipName] || mm.clips['free'] || mm.clipList[0];
      discreteMir = leftHanded && clipName !== 'spinL' ? 1 : 0;
      discreteTime = lerp(0.05, Math.min(1.15, discreteClip.len - 0.05), u);
      ballAttachMode = 'dribble';
      useFootLock = true;
    } else if (p.action === 'stumble') {
      const u = clamp01(1 - p.stumbleTimer / 1.25);
      discreteClip = mm.clips['stagger'] || mm.clips['slip'] || mm.clipList[0];
      discreteMir = (p.index % 2) as 0 | 1;
      discreteTime = lerp(0.05, Math.min(1.4, discreteClip.len - 0.05), u);
      useFootLock = true;
    } else if (p.action === 'gbPose' || p.action === 'celebrate') {
      discreteClip = mm.clips['soar'] || mm.clips['wait1'] || mm.clipList[0];
      discreteTime = (time * 0.8 + p.index) % Math.max(0.4, discreteClip.len);
    }

    if (discreteClip) {
      if (this.lastAction !== p.action || this.fresh || !this.play || this.play.c !== discreteClip) {
        this.switchClip(mm, { c: discreteClip, t: discreteTime, mir: discreteMir }, safeDt);
      }
      this.play!.t = discreteTime;
      this.play!.mir = discreteMir;
      mm.sample(discreteClip, discreteTime, discreteMir, this.srcPose, this.info);
    } else {
      // CONTINUOUS TRAJECTORY MOTION MATCHING across 72 CMU clips!
      useFootLock = p.y <= 0.06;
      ballAttachMode = p.hasBall ? 'dribble' : 'none';
      const { tags, hand, desiredLow } = this.pickTagsAndHand(p, spd, tightDefense);

      // Advance current clip cleanly forward
      if (this.play) {
        const rate = p.hasBall && spd > 3.6 ? clamp(spd / 3.8, 0.9, 1.35) : 1.0;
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
        // Build 35-feature trajectory query in character's current local frame!
        const cy = Math.cos(this.yaw);
        const sy = Math.sin(this.yaw);
        const toLoc = (wx: number, wz: number): [number, number] => [
          wx * cy - wz * sy,
          wx * sy + wz * cy,
        ];

        // Current pose & foot velocities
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

        // Back trajectory (-0.25s)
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

        // Future trajectory (+0.20, +0.40, +0.65s) + desired heading turn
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
          // Only jump clips if current clip is invalid/ending OR new match beats current by a meaningful margin (prevents jitter!)
          const forceJump = !this.play || !mm.fits(this.play, tags, hand) || this.play.t >= this.play.c.len - 0.18;
          if (forceJump || m.cost < m.own * 0.78 - 0.12) {
            this.switchClip(mm, m, safeDt);
          }
        }
      }

      if (this.play) {
        mm.sample(this.play.c, this.play.t, this.play.mir, this.srcPose, this.info);
      }
    }

    this.lastAction = p.action;

    // 4. Decay inertialization spring & assemble final target-space pose
    decayInertial(this.off, this.offV, safeDt, 0.13);
    this.prevPose.set(this.curPose);
    for (let i = 0; i < POSE_SPATIAL_N; i++) {
      this.curPose[i] = this.srcPose[i] + this.off[i];
    }
    this.curPose[OFF.curl] = 0.36;
    this.curPose[OFF.curl + 1] = 0.36;
    this.curPose[OFF.spr] = 0.52;
    this.curPose[OFF.spr + 1] = 0.52;

    // 5. Position 3D avatar container on court
    const visY =
      p.action === 'dunk' || p.action === 'oopCatch'
        ? Math.min(1.58, p.y * 0.58)
        : Math.min(1.28, p.y * 0.72);
    this.avatar.container.position.set(p.x, visY, p.z);
    this.avatar.container.rotation.set(pitchFlipX, renderYaw, 0);

    // 6. World-Space IK Foot Locking (plants sneakers cleanly on court during contact -> ZERO ice-skating!)
    const S = this.avatar.size;
    const cyR = Math.cos(renderYaw);
    const syR = Math.sin(renderYaw);
    for (const fi of [0, 1] as const) {
      const f = this.feet[fi];
      const fOff = fi === 0 ? OFF.lLt : OFF.lRt;
      const lx = this.curPose[fOff] * S;
      const lz = this.curPose[fOff + 2] * S;
      // Local -> World foot position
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
        if (dist > 0.36) {
          // Soft-release if player snapped hard to prevent overstretched knees
          f.wx = wx + (dxW / dist) * 0.36;
          f.wz = wz + (dzW / dist) * 0.36;
        }
        // Convert world lock delta back to character-local space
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
        this.curPose[fOff + 1] = Math.max(RIG_LEN.ankle * 0.96, Math.min(RIG_LEN.ankle * 1.15, this.curPose[fOff + 1]));
      }
    }

    // 7. Expressive Signature Dunk Arm Choreography & Hand-Ball Lock!
    let handBallWorldPos: THREE.Vector3 | null = null;
    if (p.hasBall && dunkStyleMode && (ballAttachMode === 'dunk_1h' || ballAttachMode === 'dunk_2h')) {
      const u = p.dunkScored ? Math.max(0.76, actionProgress(p)) : actionProgress(p);
      const dunkSide: 'L' | 'R' = leftHanded ? 'L' : 'R';
      const offSide: 'L' | 'R' = dunkSide === 'L' ? 'R' : 'L';
      const sgn = dunkSide === 'L' ? 1 : -1;
      const slam = ss(0.55, 0.82, u);
      const cock = ss(0.08, 0.48, u) * (1 - ss(0.52, 0.72, u));
      let bx = sgn * 0.16;
      let by = 1.98;
      let bz = 0.28;

      if (ballAttachMode === 'dunk_2h') {
        // Two-hand power rim-shatter slam!
        bx = 0;
        by = lerp(1.94, 2.06, cock) - slam * 0.22;
        bz = lerp(-0.22, 0.46, ss(0.42, 0.76, u));
        this.curPose[OFF.aLp] = 0.42;
        this.curPose[OFF.aLp + 1] = 0.36;
        this.curPose[OFF.aLp + 2] = 0.42;
        this.curPose[OFF.aRp] = -0.42;
        this.curPose[OFF.aRp + 1] = 0.36;
        this.curPose[OFF.aRp + 2] = 0.42;
        this.gripHandOnBall('L', bx + 0.08, by, bz, -1, 0, 0.1, 0.58, 0.85);
        this.gripHandOnBall('R', bx - 0.08, by, bz, 1, 0, 0.1, 0.58, 0.85);
      } else {
        // Set crisp athletic elbow pole on dunking arm + MJ counterbalance pose on off-arm!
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

        if (dunkStyleMode === 'windmill' || dunkStyleMode === 'spin360') {
          // Full 360 windmill sweeping arc around the hip and up over the rim!
          const ang = lerp(-0.75, Math.PI * 1.48, ss(0.06, 0.76, u));
          bx = sgn * (0.22 + Math.sin(u * Math.PI) * 0.1);
          by = 1.48 + Math.sin(ang) * 0.58 + slam * 0.12;
          bz = 0.08 + Math.cos(ang) * 0.52 + slam * 0.3;
          this.gripHandOnBall(dunkSide, bx, by, bz, -sgn * 0.25, -0.85, 0.35, 0.56, 0.85);
        } else if (dunkStyleMode === 'betweenLegs') {
          const under = ss(0.18, 0.42, u) * (1 - ss(0.46, 0.66, u));
          bx = sgn * lerp(0.16, 0.02, under);
          by = lerp(2.02, 0.86, under) - slam * 0.18;
          bz = lerp(0.42, 0.22, under);
          this.gripHandOnBall(dunkSide, bx, by, bz, -sgn * 0.2, -0.88, 0.3, 0.56, 0.85);
        } else {
          // Classic MJ Air-Walk Tomahawk cock-back & rim slam!
          bx = sgn * 0.15;
          by = lerp(2.0, 2.1, cock) - slam * 0.22;
          bz = lerp(-0.32, 0.48, slam);
          this.gripHandOnBall(dunkSide, bx, by, bz, -sgn * 0.18, -0.85, 0.38, 0.56, 0.85);
        }
      }

      solveRigPose(this.curPose, this.avatar.rig, this.frames);
      this.avatar.applyFrames(this.frames);
      this.avatar.container.updateMatrixWorld(true);
      _v1.set(bx * S, by * S, bz * S).applyMatrix4(this.avatar.container.matrixWorld);
      handBallWorldPos = _v1.clone();
    } else if (p.action === 'pass' || p.action === 'inbound' || p.action === 'shove') {
      const u = actionProgress(p);
      const push = Math.sin(u * Math.PI);
      const bz = lerp(0.32, 0.68, push);
      const by = 1.24;
      if (p.action === 'shove') {
        this.gripHandOnBall('L', 0.22, by, bz, 0, 0, 1, 0.15, 0.8);
        this.gripHandOnBall('R', -0.22, by, bz, 0, 0, 1, 0.15, 0.8);
      } else if (u < 0.42 && p.hasBall) {
        this.gripHandOnBall('L', 0.08, by, bz, -1, 0, 0.1, 0.45, 0.75);
        this.gripHandOnBall('R', -0.08, by, bz, 1, 0, 0.1, 0.45, 0.75);
      }
      solveRigPose(this.curPose, this.avatar.rig, this.frames);
      this.avatar.applyFrames(this.frames);
      this.avatar.container.updateMatrixWorld(true);
      if (p.hasBall && p.action !== 'shove') {
        _v1.set(0, by * S, bz * S).applyMatrix4(this.avatar.container.matrixWorld);
        handBallWorldPos = _v1.clone();
      }
    } else {
      // Solve full 43-bone Rocketbox skeleton cleanly!
      solveRigPose(this.curPose, this.avatar.rig, this.frames);
      this.avatar.applyFrames(this.frames);
      this.avatar.container.updateMatrixWorld(true);

      if (p.hasBall && this.frames.joints) {
        _matWorld.copy(this.avatar.bodyGroup.matrixWorld);
        if (ballAttachMode === 'gather') {
          _v1.copy(this.frames.joints.handL).lerp(this.frames.joints.handR, 0.5).applyMatrix4(_matWorld);
          _v1.y += 0.06;
          handBallWorldPos = _v1.clone();
        } else if (ballAttachMode === 'shot') {
          const j = leftHanded ? this.frames.joints.handL : this.frames.joints.handR;
          _v1.copy(j).applyMatrix4(_matWorld);
          _v1.y += 0.1;
          handBallWorldPos = _v1.clone();
        } else if (ballAttachMode === 'dribble') {
          // Determine which hand is dribbling from active CMU clip (or outside hand)
          const useLeft = this.play && this.play.c.hand ? this.play.c.hand * (this.play.mir ? -1 : 1) > 0 : leftHanded;
          const j = useLeft ? this.frames.joints.handL : this.frames.joints.handR;
          _v1.copy(j).applyMatrix4(_matWorld);
          const u = (((p.dribblePhase % Math.PI) + Math.PI) % Math.PI) / Math.PI;
          const bounce = Math.sin(u * Math.PI);
          const arc = Math.pow(bounce, 0.72);
          const topY = Math.max(BALL_RADIUS + 0.04, _v1.y - BALL_RADIUS - 0.012);
          handBallWorldPos = new THREE.Vector3(
            _v1.x + Math.sin(renderYaw) * 0.05,
            lerp(BALL_RADIUS, topY, arc),
            _v1.z + Math.cos(renderYaw) * 0.05,
          );
        }
      }
    }

    this.fresh = false;
    const headW = _v2.set(0, 1.75 * S, 0);
    if (this.frames.joints) {
      headW.copy(this.frames.joints.head).applyMatrix4(this.avatar.bodyGroup.matrixWorld);
    }
    return {
      handBallWorldPos,
      headWorldPos: headW.clone(),
    };
  }
}
