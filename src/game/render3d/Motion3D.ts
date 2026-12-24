import * as THREE from 'three';
import { BALL_RADIUS, PlayerState } from '../types';
import { Athlete3DInstance } from './Athlete3D';

const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _pC = new THREE.Vector3();
const _curDir = new THREE.Vector3();
const _desDir = new THREE.Vector3();
const _deltaQ = new THREE.Quaternion();
const _parentQ = new THREE.Quaternion();
const _curWorldQ = new THREE.Quaternion();
const _targetLocalQ = new THREE.Quaternion();
const _rootQ = new THREE.Quaternion();
const _invRootQ = new THREE.Quaternion();
const _vTmp = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vTarget = new THREE.Vector3();

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function ss(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function actionProgress(p: PlayerState): number {
  if (p.actionDuration <= 0) return 0.5;
  return clamp01(1 - p.actionTimer / p.actionDuration);
}

function aimBoneChar(
  ath: Athlete3DInstance,
  boneName: string,
  childName: string,
  charDir: THREE.Vector3,
  blend = 1.0,
): void {
  const bone = ath.bones[boneName];
  const child = ath.bones[childName];
  if (!bone || !child || !bone.parent) return;
  ath.root.updateMatrixWorld(true);
  bone.getWorldPosition(_pA);
  child.getWorldPosition(_pB);
  _curDir.copy(_pB).sub(_pA);
  if (_curDir.lengthSq() < 1e-6) return;
  _curDir.normalize();

  ath.root.getWorldQuaternion(_rootQ);
  _desDir.copy(charDir).normalize().applyQuaternion(_rootQ);
  _deltaQ.setFromUnitVectors(_curDir, _desDir);

  bone.parent.getWorldQuaternion(_parentQ);
  bone.getWorldQuaternion(_curWorldQ);
  _targetLocalQ.copy(_parentQ).invert().multiply(_deltaQ.multiply(_curWorldQ));
  bone.quaternion.slerp(_targetLocalQ, blend);
  bone.updateMatrixWorld(true);
}

/**
 * Pole-vector 2-Bone Analytical Limb IK Solver (prevents inverted knees and stiff elbows!)
 * targetChar and poleChar are in character-local meters (+Z forward, +Y up, +X left).
 */
function solve2BoneIK(
  ath: Athlete3DInstance,
  upperName: string,
  midName: string,
  endName: string,
  tx: number,
  ty: number,
  tz: number,
  px: number,
  py: number,
  pz: number,
  blend = 1.0,
): void {
  const bUpper = ath.bones[upperName];
  const bMid = ath.bones[midName];
  const bEnd = ath.bones[endName];
  if (!bUpper || !bMid || !bEnd) return;

  ath.root.updateMatrixWorld(true);
  bUpper.getWorldPosition(_pA);
  bMid.getWorldPosition(_pB);
  bEnd.getWorldPosition(_pC);

  const len1 = _pA.distanceTo(_pB);
  const len2 = _pB.distanceTo(_pC);
  if (len1 < 1e-4 || len2 < 1e-4) return;

  _vTarget.set(tx, ty, tz).applyMatrix4(ath.root.matrixWorld);
  _vPole.set(px, py, pz).applyMatrix4(ath.root.matrixWorld);

  const toTarget = _vTmp.copy(_vTarget).sub(_pA);
  const maxDist = (len1 + len2) * 0.992;
  const minDist = Math.abs(len1 - len2) + 0.02;
  const dist = clamp(toTarget.length(), minDist, maxDist);
  const dirT = toTarget.clone().normalize();

  const cosAngle = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const sinAngle = Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));

  const toPole = _vPole.sub(_pA);
  const poleProj = toPole.sub(dirT.clone().multiplyScalar(toPole.dot(dirT)));
  if (poleProj.lengthSq() < 1e-6) poleProj.set(0, 0, 1);
  poleProj.normalize();

  const midTargetW = _pA
    .clone()
    .addScaledVector(dirT, len1 * cosAngle)
    .addScaledVector(poleProj, len1 * sinAngle);

  const upperDirW = midTargetW.clone().sub(_pA).normalize();
  const lowerDirW = _vTarget.clone().sub(midTargetW).normalize();

  ath.root.getWorldQuaternion(_rootQ);
  _invRootQ.copy(_rootQ).invert();
  aimBoneChar(ath, upperName, midName, upperDirW.applyQuaternion(_invRootQ), blend);
  aimBoneChar(ath, midName, endName, lowerDirW.applyQuaternion(_invRootQ), blend);
}

const _retargetDir = new THREE.Vector3();

function retargetLimb(
  ath: Athlete3DInstance,
  srcA: string,
  srcB: string,
  dstA: string,
  dstB: string,
  blend = 1.0,
): void {
  const sA = ath.driverBones[srcA];
  const sB = ath.driverBones[srcB];
  if (!sA || !sB) return;
  sA.getWorldPosition(_pA);
  sB.getWorldPosition(_pB);
  _retargetDir.copy(_pB).sub(_pA);
  if (_retargetDir.lengthSq() < 1e-6) return;
  _retargetDir.normalize();
  aimBoneChar(ath, dstA, dstB, _retargetDir, blend);
}

function applyTorso(ath: Athlete3DInstance, pitch: number, yaw: number, roll: number): void {
  const s1 = ath.bones['spine_01'];
  const s2 = ath.bones['spine_02'];
  const s3 = ath.bones['spine_03'];
  if (s1) {
    s1.rotation.x += pitch * 0.45;
    s1.rotation.y += yaw * 0.4;
    s1.rotation.z += roll * 0.45;
  }
  if (s2) {
    s2.rotation.x += pitch * 0.35;
    s2.rotation.y += yaw * 0.35;
    s2.rotation.z += roll * 0.35;
  }
  if (s3) {
    s3.rotation.x += pitch * 0.2;
    s3.rotation.y += yaw * 0.25;
    s3.rotation.z += roll * 0.2;
  }
}

function curlFingers(ath: Athlete3DInstance, curl = 0.44): void {
  for (const side of ['l', 'r']) {
    for (const f of ['index', 'middle', 'ring', 'pinky']) {
      for (const seg of ['01', '02', '03']) {
        const fb = ath.bones[`${f}_${seg}_${side}`];
        if (fb) fb.rotation.x += curl;
      }
    }
  }
}

function groundSneakers(ath: Athlete3DInstance, targetFloorY = 0): void {
  ath.root.updateMatrixWorld(true);
  const lf = ath.bones['foot_l'];
  const rf = ath.bones['foot_r'];
  const lb = ath.bones['ball_l'];
  const rb = ath.bones['ball_r'];
  if (!lf || !rf) return;
  lf.getWorldPosition(_pA);
  rf.getWorldPosition(_pB);
  let minY = Math.min(_pA.y - 0.088, _pB.y - 0.088);
  if (lb && rb) {
    lb.getWorldPosition(_pA);
    rb.getWorldPosition(_pB);
    minY = Math.min(minY, _pA.y - 0.032, _pB.y - 0.032);
  }
  ath.root.position.y += targetFloorY - minY;
  ath.root.updateMatrixWorld(true);
}

export interface AthleteStepOutput {
  facingRight: boolean;
  roar: boolean;
  handBallWorldPos: THREE.Vector3 | null;
}

const _ballOut = new THREE.Vector3();

/**
 * Advances one 3D athlete by dt using Mixamo locomotion + 2-Bone Analytical IK + 5 Signature Dunks!
 * Returns exact 3D hand-synced basketball position whenever the player holds/dribbles/dunks the ball.
 */
export function stepAthlete3D(
  ath: Athlete3DInstance,
  p: PlayerState,
  dt: number,
  time: number,
  tightDefense: boolean,
): AthleteStepOutput {
  const rawSpeed = Math.hypot(p.vx, p.vz);
  ath.speedSmooth += (rawSpeed - ath.speedSmooth) * Math.min(1, dt * 11);
  const spd = ath.speedSmooth;

  const isAirAction =
    p.action === 'dunk' ||
    p.action === 'oopCatch' ||
    p.action === 'shoot' ||
    p.action === 'gather' ||
    p.action === 'pumpFake' ||
    p.action === 'block';
  const isDefGuard =
    tightDefense && !p.hasBall && p.y <= 0.06 && (p.action === 'run' || p.action === 'idle') && spd < 4.5;

  // 1. Compute smooth 3D character yaw (0 = facing camera +Z, +PI/2 = facing right hoop +X, -PI/2 = facing left hoop -X)
  let targetYaw = p.facing >= 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
  let extraSpinYaw = 0;

  if (p.action === 'dunk' || p.action === 'oopCatch') {
    const u = p.dunkScored ? Math.max(0.76, actionProgress(p)) : actionProgress(p);
    targetYaw = p.facing >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    if (p.dunkStyle === 'spin360' || p.dunkStyle === 'windmill') {
      extraSpinYaw = p.facing * ss(0.1, 0.72, u) * Math.PI * 2.0;
    }
  } else if (p.action === 'trick') {
    const u = actionProgress(p);
    if (p.trickType === 'spin') {
      extraSpinYaw = p.facing * ss(0.05, 0.92, u) * Math.PI * 2.0;
    } else {
      targetYaw = p.facing * (Math.PI * 0.38 + Math.sin(u * Math.PI * 2) * 0.25);
    }
  } else if (p.action === 'stumble') {
    const u = clamp01(1 - p.stumbleTimer / 1.25);
    targetYaw = p.facing * (Math.PI * 0.34 - Math.sin(u * Math.PI) * 0.45);
  } else if (isDefGuard) {
    targetYaw = p.facing * Math.PI * 0.34;
  } else if (spd > 0.45 && !isAirAction) {
    // True 3D movement heading!
    targetYaw = Math.atan2(p.vx, Math.max(-0.4, p.vz * 0.85 + 0.35));
  } else {
    targetYaw = p.facing * Math.PI * 0.38;
  }

  const turnAlpha = 1 - Math.exp(-dt * (isAirAction ? 16 : 11));
  ath.facingYaw = lerpAngle(ath.facingYaw, targetYaw, turnAlpha);
  const finalYaw = ath.facingYaw + extraSpinYaw;

  // 2. Drive invisible Mixamo locomotion skeleton
  let wIdle = 0;
  let wWalk = 0;
  let wRun = 0;
  if (isAirAction || p.action === 'stumble' || p.action === 'gbPose' || p.action === 'celebrate') {
    wIdle = 1;
  } else if (isDefGuard) {
    wWalk = clamp01((spd - 0.15) / 1.15);
    wIdle = 1 - wWalk;
  } else if (p.action === 'trick' || p.action === 'steal' || p.action === 'shove') {
    wWalk = 0.78;
    wIdle = 0.22;
  } else {
    wIdle = 1 - ss(0.18, 0.95, spd);
    wRun = ss(2.7, 4.9, spd);
    wWalk = Math.max(0, 1 - wIdle - wRun);
  }
  const wSum = Math.max(0.0001, wIdle + wWalk + wRun);
  ath.actIdle.setEffectiveWeight(wIdle / wSum);
  ath.actWalk.setEffectiveWeight(wWalk / wSum);
  ath.actRun.setEffectiveWeight(wRun / wSum);
  ath.actIdle.setEffectiveTimeScale(1.0);
  ath.actWalk.setEffectiveTimeScale(clamp(spd / 1.55, 0.65, 2.1));
  ath.actRun.setEffectiveTimeScale(clamp(spd / 3.95, 0.75, 1.85));
  ath.mixer.update(dt);
  ath.driverRoot.updateMatrixWorld(true);

  // 3. Position 3D container on the true 24m x 14m court (scale dunk altitude cleanly so hand hits 3.05m rim!)
  const visY =
    p.action === 'dunk' || p.action === 'oopCatch'
      ? Math.min(1.52, p.y * 0.56)
      : Math.min(1.35, p.y * 0.76);

  for (let i = 0; i < ath.boneList.length; i++) {
    ath.boneList[i].quaternion.copy(ath.restQuats[i]);
  }
  ath.container.position.set(p.x, visY, p.z);
  ath.root.position.set(0, 0, 0);
  ath.root.rotation.set(0, finalYaw, 0);
  ath.root.scale.set(ath.profile.sxz, ath.profile.sy, ath.profile.sxz);
  ath.root.updateMatrixWorld(true);

  // Retarget Mixamo locomotion base
  retargetLimb(ath, 'mixamorigHips', 'mixamorigSpine2', 'spine_01', 'spine_03', 0.55);
  retargetLimb(ath, 'mixamorigLeftUpLeg', 'mixamorigLeftLeg', 'thigh_l', 'calf_l', 1.0);
  retargetLimb(ath, 'mixamorigLeftLeg', 'mixamorigLeftFoot', 'calf_l', 'foot_l', 1.0);
  retargetLimb(ath, 'mixamorigRightUpLeg', 'mixamorigRightLeg', 'thigh_r', 'calf_r', 1.0);
  retargetLimb(ath, 'mixamorigRightLeg', 'mixamorigRightFoot', 'calf_r', 'foot_r', 1.0);
  retargetLimb(ath, 'mixamorigLeftArm', 'mixamorigLeftForeArm', 'upperarm_l', 'lowerarm_l', 0.9);
  retargetLimb(ath, 'mixamorigLeftForeArm', 'mixamorigLeftHand', 'lowerarm_l', 'hand_l', 0.9);
  retargetLimb(ath, 'mixamorigRightArm', 'mixamorigRightForeArm', 'upperarm_r', 'lowerarm_r', 0.9);
  retargetLimb(ath, 'mixamorigRightForeArm', 'mixamorigRightHand', 'lowerarm_r', 'hand_r', 0.9);

  let fingerCurl = 0.44;
  let pitchFlipX = 0;
  let useTwoHandBall = false;
  let dribbleBallLocal: [number, number, number] | null = null;

  // 4. 2-Bone IK Basketball Action Layer + 5 Distinct Signature Acrobatic Dunks!
  if (p.action === 'dunk' || p.action === 'oopCatch') {
    const u = p.dunkScored ? Math.max(0.76, actionProgress(p)) : actionProgress(p);
    const style = p.dunkStyle;
    const soar = ss(0.1, 0.34, u) * (1 - ss(0.84, 1.0, u));
    const slamPush = ss(0.62, 0.8, u);

    if (style === 'backboardShatter' || style === 'gamebreaker' || style === 'selfOop') {
      // SIGNATURE DUNK 1: TWO-HAND POWER RIM-HANGER MONSTER JAM!
      useTwoHandBall = true;
      const cock = ss(0.08, 0.48, u) * (1 - ss(0.52, 0.72, u));
      const hang = ss(0.66, 0.84, u);
      applyTorso(ath, -0.34 * cock + 0.16 * hang, 0, 0);
      const legFwd = lerp(-0.32, 0.48, hang);
      solve2BoneIK(ath, 'thigh_l', 'calf_l', 'foot_l', 0.2, 0.32, legFwd, 0.28, 0.65, 0.85, 0.96);
      solve2BoneIK(ath, 'thigh_r', 'calf_r', 'foot_r', -0.2, 0.36, legFwd + 0.08, -0.28, 0.68, 0.85, 0.96);
      const hY = lerp(1.94, 1.88, hang) + cock * 0.12;
      const hZ = lerp(-0.18, 0.38, ss(0.45, 0.74, u));
      solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.15, hY, hZ, -0.48, 1.78, 0.15, 0.98);
      solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.15, hY, hZ, 0.48, 1.78, 0.15, 0.98);
      fingerCurl = 0.58;
    } else if (style === 'windmill' || style === 'spin360') {
      // SIGNATURE DUNK 2 & 3: 360° WINDMILL / 360° MONSTER SPIN!
      const windAng = lerp(-0.55, Math.PI * 1.56, ss(0.06, 0.74, u));
      const rRad = 0.62;
      const rHandY = 1.44 + Math.sin(windAng) * rRad + slamPush * 0.24;
      const rHandZ = 0.1 + Math.cos(windAng) * rRad + slamPush * 0.42;
      const rHandX = -0.22 - Math.sin(u * Math.PI) * 0.12 + slamPush * 0.14;
      applyTorso(ath, lerp(-0.22, 0.28, slamPush), lerp(-0.3, 0.24, slamPush), -0.1);
      solve2BoneIK(ath, 'thigh_r', 'calf_r', 'foot_r', -0.18, 0.44, 0.34, -0.25, 0.85, 0.95, 0.96);
      solve2BoneIK(ath, 'thigh_l', 'calf_l', 'foot_l', 0.18, 0.24, -0.44, 0.25, 0.45, 0.25, 0.96);
      solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', rHandX, rHandY, rHandZ, -0.62, rHandY - 0.15, -0.35, 0.98);
      solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.52, 1.32 - slamPush * 0.25, -0.18, 0.68, 1.15, -0.55, 0.92);
      fingerCurl = 0.52;
    } else if (style === 'betweenLegs' || style === 'frontFlip') {
      // SIGNATURE DUNK 4: EASTBAY BETWEEN-THE-LEGS / ACROBATIC FRONT-FLIP JAM!
      if (style === 'frontFlip') {
        pitchFlipX = ss(0.12, 0.74, u) * Math.PI * 2.0;
      }
      const passUnder = ss(0.18, 0.42, u) * (1 - ss(0.45, 0.65, u));
      applyTorso(ath, 0.25 * passUnder - 0.15 * slamPush, -0.18 * passUnder, 0);
      solve2BoneIK(ath, 'thigh_l', 'calf_l', 'foot_l', 0.22, 0.62 * passUnder + 0.34, 0.52 * passUnder + 0.1, 0.28, 0.92, 0.95, 0.96);
      solve2BoneIK(ath, 'thigh_r', 'calf_r', 'foot_r', -0.18, 0.24, -0.36, -0.25, 0.45, 0.3, 0.96);
      const rY = lerp(1.92, 0.82, passUnder);
      const rZ = lerp(0.38, 0.24, passUnder);
      solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.18, rY, rZ, -0.55, 1.55, -0.2, 0.96);
      solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.38, lerp(1.3, 0.92, passUnder), 0.2, 0.62, 1.15, -0.25, 0.9);
      fingerCurl = 0.54;
    } else {
      // SIGNATURE DUNK 5: CLASSIC JORDAN AIR-WALK TOMAHAWK!
      const cock = ss(0.12, 0.46, u) * (1 - ss(0.5, 0.72, u));
      applyTorso(ath, -0.24 * cock + 0.22 * slamPush, -0.24 * cock + 0.16 * slamPush, -0.06);
      solve2BoneIK(ath, 'thigh_r', 'calf_r', 'foot_r', -0.18, 0.46 * soar + 0.12, 0.42 * soar, -0.25, 0.86, 0.95, 0.96);
      solve2BoneIK(ath, 'thigh_l', 'calf_l', 'foot_l', 0.18, 0.22, -0.46 * soar, 0.25, 0.48, 0.25, 0.96);
      const rY = lerp(1.88, 1.98, cock) - slamPush * 0.12;
      const rZ = lerp(-0.34, 0.48, slamPush);
      solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.2, rY, rZ, -0.58, 1.68, -0.28, 0.98);
      solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.46, 1.24, -0.16, 0.62, 1.12, -0.45, 0.9);
      fingerCurl = 0.52;
    }
  } else if (p.action === 'gather' || p.action === 'pumpFake' || p.action === 'shoot') {
    // SMOOTH NBA JUMP SHOT / STEP-BACK FADEAWAY!
    useTwoHandBall = p.action !== 'shoot' || actionProgress(p) < 0.22;
    let dip = 0;
    let rise = 0;
    let rel = 0;
    if (p.action === 'gather') {
      const c = clamp01(p.shotCharge);
      dip = Math.sin(clamp01(c * 1.4) * Math.PI) * 0.85;
      rise = ss(0.32, 1.0, c) * 0.6;
    } else if (p.action === 'pumpFake') {
      const t = actionProgress(p);
      const lift = Math.sin(t * Math.PI);
      dip = 0.35 * (1 - lift);
      rise = 0.55 * lift;
    } else {
      const t = actionProgress(p);
      rise = 1 - ss(0.75, 1.0, t);
      rel = ss(0.06, 0.42, t) * (1 - ss(0.84, 1.0, t));
    }
    const isFade = p.vx * p.facing < -0.5 && rise > 0.2;
    applyTorso(ath, 0.18 * dip - (isFade ? 0.22 : 0.08) * rise, 0.08, 0);
    solve2BoneIK(ath, 'thigh_l', 'calf_l', 'foot_l', 0.16, 0.085 + rise * 0.12, 0.08 + dip * 0.12, 0.24, 0.48, 0.72, 0.88);
    solve2BoneIK(ath, 'thigh_r', 'calf_r', 'foot_r', -0.16, 0.085 + rise * 0.16, 0.12 + dip * 0.14, -0.24, 0.48, 0.72, 0.88);

    const shootY = lerp(1.26, 1.88, rise) + rel * 0.16;
    const shootZ = lerp(0.38, 0.32, rise) + rel * 0.24;
    solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.12, shootY, shootZ, -0.36, shootY - 0.28, 0.35, 0.96);
    solve2BoneIK(
      ath,
      'upperarm_l',
      'lowerarm_l',
      'hand_l',
      0.14,
      lerp(1.24, 1.72, rise) - rel * 0.1,
      lerp(0.38, 0.28, rise),
      0.42,
      1.32,
      0.22,
      0.92,
    );
    fingerCurl = 0.25 + rel * 0.35;
  } else if (p.action === 'block') {
    const u = actionProgress(p);
    const load = ss(0.0, 0.16, u) * (1 - ss(0.16, 0.3, u));
    const air = ss(0.16, 0.42, u) * (1 - ss(0.76, 0.98, u));
    const swat = ss(0.4, 0.62, u) * (1 - ss(0.78, 0.98, u));
    applyTorso(ath, 0.2 * load - 0.14 * air, -0.14 * air, 0);
    solve2BoneIK(ath, 'thigh_l', 'calf_l', 'foot_l', 0.18, 0.1 + air * 0.18, 0.08 - air * 0.16, 0.26, 0.48, 0.72, 0.88);
    solve2BoneIK(ath, 'thigh_r', 'calf_r', 'foot_r', -0.18, 0.1 + air * 0.28, 0.12 + air * 0.22, -0.26, 0.56, 0.76, 0.88);
    solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.16, lerp(1.15, 2.02, air), lerp(0.24, 0.34 + 0.28 * swat, air), -0.45, 1.65, 0.1, 0.96);
    solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.38, 1.14, 0.14, 0.56, 1.05, -0.2, 0.85);
    fingerCurl = 0.18;
  } else if (p.action === 'steal' || p.action === 'shove') {
    const u = actionProgress(p);
    const lunge = Math.sin(u * Math.PI);
    const isShove = p.action === 'shove';
    applyTorso(ath, (isShove ? 0.32 : 0.24) * lunge, (isShove ? 0.12 : -0.22) * lunge, 0);
    if (isShove) {
      // Explosive two-hand NBA Jam hard chest shove!
      solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.2, 1.24, 0.26 + 0.48 * lunge, -0.52, 1.18, -0.18, 0.96);
      solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.2, 1.24, 0.26 + 0.48 * lunge, 0.52, 1.18, -0.18, 0.96);
      fingerCurl = 0.15;
    } else {
      solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.12 + 0.18 * lunge, 0.92, 0.28 + 0.46 * lunge, -0.52, 1.08, -0.2, 0.95);
      solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.38, 1.06, 0.12, 0.56, 1.05, -0.22, 0.82);
      fingerCurl = 0.22;
    }
  } else if (p.action === 'stumble') {
    // Knocked-back ankle-breaker / shove knockdown stagger!
    const u = clamp01(1 - p.stumbleTimer / 1.25);
    const stag = Math.sin(u * Math.PI);
    const wob = Math.sin(u * Math.PI * 3.5);
    applyTorso(ath, -0.34 * stag, wob * 0.22, stag * 0.16);
    solve2BoneIK(ath, 'thigh_l', 'calf_l', 'foot_l', 0.28, 0.09, 0.24 * stag, 0.38, 0.42, 0.72, 0.82);
    solve2BoneIK(ath, 'thigh_r', 'calf_r', 'foot_r', -0.26, 0.09, -0.2 * stag, -0.36, 0.42, 0.72, 0.82);
    solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.56, 1.24 + wob * 0.2, 0.22, -0.68, 1.12, -0.25, 0.92);
    solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.56, 1.24 - wob * 0.2, 0.22, 0.68, 1.12, -0.25, 0.92);
    fingerCurl = 0.18;
  } else if (p.action === 'gbPose' || p.action === 'celebrate') {
    const pump = Math.sin(time * 10);
    applyTorso(ath, -0.1, 0, 0);
    solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.32, 1.72 + pump * 0.16, 0.26, -0.58, 1.32, -0.1, 0.94);
    solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.36, 1.48 - pump * 0.12, 0.22, 0.58, 1.22, -0.1, 0.9);
    fingerCurl = 0.72;
  } else if (p.action === 'trick' || p.action === 'pass' || p.action === 'inbound') {
    const u = actionProgress(p);
    const wave = Math.sin(u * Math.PI * 2);
    const dip = Math.sin(u * Math.PI);
    applyTorso(ath, 0.24 * dip, -wave * 0.22, -wave * 0.1);
    solve2BoneIK(ath, 'thigh_l', 'calf_l', 'foot_l', 0.22, 0.085, 0.14 * dip, 0.32, 0.46, 0.72, 0.62);
    solve2BoneIK(ath, 'thigh_r', 'calf_r', 'foot_r', -0.22, 0.085, -0.14 * dip, -0.32, 0.46, 0.72, 0.62);
    if (p.action === 'pass' || p.action === 'inbound') {
      const push = Math.sin(u * Math.PI);
      solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.16, 1.22, 0.34 + push * 0.38, -0.48, 1.15, -0.15, 0.94);
      solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.16, 1.22, 0.34 + push * 0.38, 0.48, 1.15, -0.15, 0.94);
      useTwoHandBall = u < 0.35;
    } else {
      // Snappy crossover / behind-the-back / spin dribble!
      const isBehind = p.trickType === 'behindBack';
      const xovX = Math.sin(u * Math.PI) * 0.36 * (isBehind ? -1 : 1);
      const xovZ = isBehind ? lerp(0.36, -0.28, dip) : 0.42;
      const bY = 0.14 + Math.abs(Math.cos(u * Math.PI * 2)) * 0.64;
      dribbleBallLocal = [xovX, bY, xovZ];
      const useLeft = xovX > 0.04;
      solve2BoneIK(
        ath,
        'upperarm_r',
        'lowerarm_r',
        'hand_r',
        useLeft ? -0.32 : xovX - 0.02,
        useLeft ? 0.98 : Math.max(0.76, bY + 0.1),
        useLeft ? 0.28 : xovZ - 0.04,
        -0.55,
        1.14,
        -0.22,
        0.95,
      );
      solve2BoneIK(
        ath,
        'upperarm_l',
        'lowerarm_l',
        'hand_l',
        useLeft ? xovX + 0.02 : 0.34,
        useLeft ? Math.max(0.76, bY + 0.1) : 1.02,
        useLeft ? xovZ - 0.04 : 0.28,
        0.55,
        1.14,
        -0.22,
        0.92,
      );
    }
  } else if (isDefGuard) {
    // NATURAL LOW ATHLETIC NBA DEFENSE (bent knees, active hip-level hands, ZERO zombie arms!)
    const slide = Math.sin(time * (4.2 + spd * 1.1) + p.index);
    const bounce = Math.abs(Math.cos(time * (4.2 + spd * 1.1) + p.index)) * 0.04;
    applyTorso(ath, 0.28 + bounce * 0.5, slide * 0.12, -slide * 0.05);
    solve2BoneIK(ath, 'thigh_l', 'calf_l', 'foot_l', 0.26 + slide * 0.06, 0.085, 0.08 - slide * 0.05, 0.36, 0.44, 0.68, 0.85);
    solve2BoneIK(ath, 'thigh_r', 'calf_r', 'foot_r', -0.26 + slide * 0.06, 0.085, 0.04 + slide * 0.05, -0.36, 0.44, 0.68, 0.85);
    solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.4, 0.98 + bounce, 0.32, -0.56, 1.06, -0.18, 0.92);
    solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.4, 1.14 + bounce, 0.3, 0.56, 1.08, -0.18, 0.92);
    fingerCurl = 0.25;
  } else if (p.hasBall) {
    // NATURAL BALL-HANDLER WITH 3D HAND-SYNCED DRIBBLE!
    const u = (((p.dribblePhase % Math.PI) + Math.PI) % Math.PI) / Math.PI;
    const ballArc = Math.sin(u * Math.PI);
    const bX = -0.34;
    const bZ = 0.4 + Math.min(0.1, spd * 0.02);
    const bY = BALL_RADIUS + ballArc * 0.72;
    dribbleBallLocal = [bX, bY, bZ];

    applyTorso(ath, 0.14 + Math.min(0.14, spd * 0.03), -0.06, 0);
    solve2BoneIK(
      ath,
      'upperarm_r',
      'lowerarm_r',
      'hand_r',
      bX,
      Math.max(0.76, bY + 0.1),
      bZ - 0.04,
      -0.54,
      1.14,
      -0.22,
      0.94,
    );
    // Natural bent guard off-arm when moving/protecting the ball
    if (spd < 0.8) {
      solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.32, 0.98, 0.26, 0.52, 1.12, -0.22, 0.72);
    }
    fingerCurl = 0.28 + ballArc * 0.18;
  } else if (spd < 0.45) {
    // Confident relaxed athletic ready stance (zero stiff arms!)
    const br = Math.sin(time * 2.6 + p.index * 1.4);
    applyTorso(ath, 0.06 + br * 0.02, 0, 0);
    solve2BoneIK(ath, 'thigh_l', 'calf_l', 'foot_l', 0.15, 0.085, 0.05, 0.24, 0.48, 0.58, 0.65);
    solve2BoneIK(ath, 'thigh_r', 'calf_r', 'foot_r', -0.15, 0.085, -0.04, -0.24, 0.48, 0.58, 0.65);
    solve2BoneIK(ath, 'upperarm_l', 'lowerarm_l', 'hand_l', 0.28, 0.94 + br * 0.015, 0.15, 0.42, 1.12, -0.3, 0.78);
    solve2BoneIK(ath, 'upperarm_r', 'lowerarm_r', 'hand_r', -0.28, 0.94 + br * 0.015, 0.15, -0.42, 1.12, -0.3, 0.78);
  }

  curlFingers(ath, fingerCurl);

  // 5. Silky-smooth frame-to-frame per-bone quaternion slerp!
  if (!ath.initializedQuats) {
    for (let i = 0; i < ath.boneList.length; i++) {
      ath.prevQuats[i].copy(ath.boneList[i].quaternion);
    }
    ath.initializedQuats = true;
  } else {
    const slerpAlpha = 1 - Math.exp(-dt * 20);
    for (let i = 0; i < ath.boneList.length; i++) {
      ath.prevQuats[i].slerp(ath.boneList[i].quaternion, slerpAlpha);
      ath.boneList[i].quaternion.copy(ath.prevQuats[i]);
    }
  }

  // Apply front-flip pitch if active
  if (pitchFlipX > 0.001) {
    ath.root.rotation.x = pitchFlipX;
  }

  if (p.y <= 0.05 && p.action !== 'dunk' && p.action !== 'oopCatch') {
    groundSneakers(ath, 0);
  } else {
    ath.root.updateMatrixWorld(true);
  }

  // 6. Compute exact 3D world-space basketball position when player has the ball!
  let handBallWorldPos: THREE.Vector3 | null = null;
  if (p.hasBall) {
    ath.root.updateMatrixWorld(true);
    if (dribbleBallLocal) {
      _ballOut.set(dribbleBallLocal[0], dribbleBallLocal[1], dribbleBallLocal[2]).applyMatrix4(ath.root.matrixWorld);
      _ballOut.y = Math.max(BALL_RADIUS, _ballOut.y);
      handBallWorldPos = _ballOut.clone();
    } else if (useTwoHandBall && ath.bones['hand_l'] && ath.bones['hand_r']) {
      ath.bones['hand_l'].getWorldPosition(_pA);
      ath.bones['hand_r'].getWorldPosition(_pB);
      handBallWorldPos = _pA.clone().lerp(_pB, 0.5);
      handBallWorldPos.y += 0.06;
    } else if (ath.bones['hand_r']) {
      ath.bones['hand_r'].getWorldPosition(_ballOut);
      _ballOut.y += 0.06;
      handBallWorldPos = _ballOut.clone();
    }
  }

  const roar =
    p.isOnFire ||
    p.action === 'dunk' ||
    p.action === 'oopCatch' ||
    p.action === 'block' ||
    p.action === 'shove' ||
    p.action === 'stumble' ||
    p.action === 'gbPose' ||
    p.action === 'celebrate';

  return {
    facingRight: Math.sin(finalYaw) >= 0,
    roar,
    handBallWorldPos,
  };
}
