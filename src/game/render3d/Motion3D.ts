import * as THREE from 'three';
import { BALL_RADIUS, PlayerState } from '../types';
import type { Athlete3DInstance } from './Athlete3D';
import { applyCmuClipPose, type CmuMocapBank } from './CmuMocapBank';

const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _curDir = new THREE.Vector3();
const _desDir = new THREE.Vector3();
const _retargetDir = new THREE.Vector3();
const _deltaQ = new THREE.Quaternion();
const _parentQ = new THREE.Quaternion();
const _curWorldQ = new THREE.Quaternion();
const _targetLocalQ = new THREE.Quaternion();
const _rootQ = new THREE.Quaternion();
const _ballOut = new THREE.Vector3();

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

function retargetMixamoLimb(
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

function applyTorsoAccent(ath: Athlete3DInstance, pitch: number, yaw: number, roll: number): void {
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

function curlFingers(ath: Athlete3DInstance, curl = 0.42): void {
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

/**
 * Advances one 3D athlete by dt using Real CMU Optical Basketball Mocap (crossover, drive,
 * NBA defensive slide, jump shot, soaring dunks, two-foot blocks/slams) + Mixamo off-ball
 * locomotion, with open 3/4 broadcast chest angles and 3D hand-synced basketball placement.
 */
export function stepAthlete3D(
  ath: Athlete3DInstance,
  p: PlayerState,
  dt: number,
  time: number,
  tightDefense: boolean,
  cmuBank: CmuMocapBank | null,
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
    tightDefense && !p.hasBall && p.y <= 0.06 && (p.action === 'run' || p.action === 'idle') && spd < 4.8;

  // 1. Open 3/4 broadcast chest yaw (clamped to [-0.95, +0.95] rad so front jerseys & faces NEVER flip backwards!)
  let targetYaw = p.facing >= 0 ? 0.68 : -0.68;
  let pitchFlipX = 0;

  if (p.action === 'dunk' || p.action === 'oopCatch') {
    const u = p.dunkScored ? Math.max(0.74, actionProgress(p)) : actionProgress(p);
    targetYaw = p.facing >= 0 ? 0.64 : -0.64;
    if (p.dunkStyle === 'frontFlip') {
      pitchFlipX = ss(0.12, 0.74, u) * Math.PI * 2.0;
    }
  } else if (p.action === 'shoot' || p.action === 'gather' || p.action === 'pumpFake') {
    targetYaw = p.facing >= 0 ? 0.72 : -0.72;
  } else if (p.action === 'trick') {
    const u = actionProgress(p);
    targetYaw = p.facing * (0.64 + Math.sin(u * Math.PI * 2) * 0.22);
  } else if (p.action === 'stumble') {
    const u = clamp01(1 - p.stumbleTimer / 1.25);
    targetYaw = p.facing * (0.52 - Math.sin(u * Math.PI) * 0.35);
  } else if (isDefGuard) {
    targetYaw = p.facing >= 0 ? 0.62 : -0.62;
  } else if (spd > 0.45 && !isAirAction) {
    // Keep chests cleanly open 3/4 toward the broadcast camera even when cutting toward the far sideline!
    targetYaw = clamp(Math.atan2(p.vx, Math.max(0.55, p.vz * 0.65 + 0.95)), -0.94, 0.94);
  } else {
    targetYaw = p.facing >= 0 ? 0.64 : -0.64;
  }

  const turnAlpha = 1 - Math.exp(-dt * (isAirAction ? 14 : 10));
  ath.facingYaw = lerpAngle(ath.facingYaw, targetYaw, turnAlpha);
  const finalYaw = ath.facingYaw;

  // 2. Position 3D athlete container on the court
  const visY =
    p.action === 'dunk' || p.action === 'oopCatch'
      ? Math.min(1.42, p.y * 0.54)
      : Math.min(1.25, p.y * 0.72);

  for (let i = 0; i < ath.boneList.length; i++) {
    ath.boneList[i].quaternion.copy(ath.restQuats[i]);
  }
  ath.container.position.set(p.x, visY, p.z);
  ath.root.position.set(0, 0, 0);
  ath.root.rotation.set(0, finalYaw, 0);
  ath.root.scale.set(ath.profile.sxz, ath.profile.sy, ath.profile.sxz);
  ath.root.updateMatrixWorld(true);

  let usedCmu = false;
  let fingerCurl = 0.42;
  let useTwoHandBall = false;
  let ballMode: 'hand_r' | 'two_hand' | 'dribble' = 'hand_r';

  // 3. Apply REAL CMU Optical Human Basketball Mocap for all core basketball actions!
  if (cmuBank) {
    if (p.action === 'dunk' || p.action === 'oopCatch') {
      const u = p.dunkScored ? Math.max(0.76, actionProgress(p)) : actionProgress(p);
      const isTwoHand =
        p.dunkStyle === 'backboardShatter' || p.dunkStyle === 'gamebreaker' || p.dunkStyle === 'selfOop';

      if (isTwoHand) {
        // Real CMU two-foot explosive jump (124_11) + synchronized two-hand power rim slam
        usedCmu = applyCmuClipPose(cmuBank, 'twoFootJump', lerp(0.12, 0.86, u), ath, false);
        const reach = ss(0.14, 0.56, u);
        const slam = ss(0.6, 0.82, u);
        aimBoneChar(ath, 'upperarm_r', 'lowerarm_r', new THREE.Vector3(-0.22, 0.92, lerp(-0.18, 0.48, slam)), reach * 0.9);
        aimBoneChar(ath, 'lowerarm_r', 'hand_r', new THREE.Vector3(-0.08, lerp(0.95, 0.42, slam), lerp(0.12, 0.88, slam)), reach * 0.9);
        aimBoneChar(ath, 'upperarm_l', 'lowerarm_l', new THREE.Vector3(0.22, 0.92, lerp(-0.18, 0.48, slam)), reach * 0.9);
        aimBoneChar(ath, 'lowerarm_l', 'hand_l', new THREE.Vector3(0.08, lerp(0.95, 0.42, slam), lerp(0.12, 0.88, slam)), reach * 0.9);
        useTwoHandBall = true;
        ballMode = 'two_hand';
        fingerCurl = 0.54;
      } else {
        // Real CMU soaring basketball dunk / layup (124_06, peak rim reach right at u = 0.50!)
        usedCmu = applyCmuClipPose(cmuBank, 'layupDunk', lerp(0.08, 0.84, u), ath, false);
        ballMode = 'hand_r';
        fingerCurl = 0.5;
      }
    } else if (p.action === 'gather' || p.action === 'pumpFake' || p.action === 'shoot') {
      // Real CMU basketball jump shot (124_05, peak gooseneck release at normU = 0.50!)
      let clipU = 0.2;
      if (p.action === 'gather') {
        clipU = lerp(0.06, 0.36, clamp01(p.shotCharge));
        useTwoHandBall = true;
        ballMode = 'two_hand';
      } else if (p.action === 'pumpFake') {
        const t = actionProgress(p);
        clipU = lerp(0.12, 0.38, Math.sin(t * Math.PI));
        useTwoHandBall = true;
        ballMode = 'two_hand';
      } else {
        const t = actionProgress(p);
        clipU = lerp(0.4, 0.88, t);
        useTwoHandBall = t < 0.16;
        ballMode = useTwoHandBall ? 'two_hand' : 'hand_r';
      }
      usedCmu = applyCmuClipPose(cmuBank, 'jumpshot', clipU, ath, false);
      fingerCurl = 0.3;
    } else if (p.action === 'block') {
      // Real CMU two-foot explosive vertical leap (124_11) + high swatting right arm!
      const u = actionProgress(p);
      usedCmu = applyCmuClipPose(cmuBank, 'twoFootJump', lerp(0.08, 0.9, u), ath, false);
      const air = ss(0.12, 0.4, u) * (1 - ss(0.76, 0.98, u));
      if (air > 0.05) {
        aimBoneChar(ath, 'upperarm_r', 'lowerarm_r', new THREE.Vector3(-0.14, 0.96, 0.22), air * 0.85);
        aimBoneChar(ath, 'lowerarm_r', 'hand_r', new THREE.Vector3(-0.08, 0.92, 0.36), air * 0.85);
      }
      fingerCurl = 0.2;
    } else if (p.action === 'trick') {
      // Real CMU feint-left / explosive crossover drive (102_18)!
      const u = actionProgress(p);
      usedCmu = applyCmuClipPose(cmuBank, 'crossover', lerp(0.12, 0.95, u), ath, false);
      ballMode = 'dribble';
      fingerCurl = 0.34;
    } else if (isDefGuard || p.action === 'steal') {
      // Real CMU NBA low defensive slide (102_26)!
      const slideU = (time * (0.62 + spd * 0.26) + p.index * 0.37) % 2;
      usedCmu = applyCmuClipPose(cmuBank, 'defense', slideU, ath, true);
      if (p.action === 'steal') {
        const lunge = Math.sin(actionProgress(p) * Math.PI);
        aimBoneChar(ath, 'upperarm_r', 'lowerarm_r', new THREE.Vector3(-0.08, -0.25, 0.96), lunge * 0.75);
        aimBoneChar(ath, 'lowerarm_r', 'hand_r', new THREE.Vector3(0.12, -0.15, 0.98), lunge * 0.75);
      }
      fingerCurl = 0.24;
    } else if (p.action === 'pass' || p.action === 'inbound' || p.action === 'shove') {
      const u = actionProgress(p);
      const push = Math.sin(u * Math.PI);
      usedCmu = applyCmuClipPose(cmuBank, 'defense', 0.35, ath, false);
      aimBoneChar(ath, 'upperarm_r', 'lowerarm_r', new THREE.Vector3(-0.22, -0.05, 0.97), push * 0.85);
      aimBoneChar(ath, 'lowerarm_r', 'hand_r', new THREE.Vector3(-0.08, 0.04, 0.99), push * 0.85);
      aimBoneChar(ath, 'upperarm_l', 'lowerarm_l', new THREE.Vector3(0.22, -0.05, 0.97), push * 0.85);
      aimBoneChar(ath, 'lowerarm_l', 'hand_l', new THREE.Vector3(0.08, 0.04, 0.99), push * 0.85);
      useTwoHandBall = p.action !== 'shove' && u < 0.38;
      ballMode = useTwoHandBall ? 'two_hand' : 'hand_r';
      fingerCurl = 0.22;
    } else if (p.action === 'stumble') {
      const u = clamp01(1 - p.stumbleTimer / 1.25);
      const stag = Math.sin(u * Math.PI);
      usedCmu = applyCmuClipPose(cmuBank, 'defense', 0.65, ath, false);
      applyTorsoAccent(ath, -0.28 * stag, Math.sin(u * Math.PI * 3) * 0.16, stag * 0.14);
      fingerCurl = 0.2;
    } else if (p.action === 'gbPose' || p.action === 'celebrate') {
      const pump = 0.5 + 0.5 * Math.sin(time * 8);
      usedCmu = applyCmuClipPose(cmuBank, 'twoFootJump', lerp(0.32, 0.56, pump), ath, false);
      aimBoneChar(ath, 'upperarm_r', 'lowerarm_r', new THREE.Vector3(-0.35, 0.88, 0.28), 0.78);
      aimBoneChar(ath, 'lowerarm_r', 'hand_r', new THREE.Vector3(-0.18, 0.96, 0.22), 0.78);
      fingerCurl = 0.68;
    } else if (p.hasBall) {
      // Real CMU basketball dribble run (102_05) / driving attack (102_30) / poised crossover dribble (102_18)!
      if (spd > 2.4) {
        const driveU = (time * clamp(spd * 0.42, 0.9, 2.2) + p.index * 0.29) % 2;
        usedCmu = applyCmuClipPose(cmuBank, spd > 4.2 ? 'dribbleRun' : 'drive', driveU, ath, true);
      } else if (spd > 0.35) {
        const xovU = (time * clamp(spd * 0.45, 0.55, 1.35) + p.index * 0.31) % 2;
        usedCmu = applyCmuClipPose(cmuBank, 'crossover', lerp(0.18, 0.82, xovU <= 1 ? xovU : 2 - xovU), ath, false);
      } else {
        // Poised standing live dribble using natural CMU basketball stance
        const idleU = 0.26 + Math.sin(time * 4.5 + p.index) * 0.08;
        usedCmu = applyCmuClipPose(cmuBank, 'crossover', idleU, ath, false);
      }
      ballMode = 'dribble';
      fingerCurl = 0.34;
    }
  }

  // 4. Off-ball locomotion (or fallback if CMU bank still loading): smooth Mixamo idle/walk/run
  if (!usedCmu) {
    const wIdle = 1 - ss(0.18, 0.95, spd);
    const wRun = ss(2.7, 4.9, spd);
    const wWalk = Math.max(0, 1 - wIdle - wRun);
    const wSum = Math.max(0.0001, wIdle + wWalk + wRun);
    ath.actIdle.setEffectiveWeight(wIdle / wSum);
    ath.actWalk.setEffectiveWeight(wWalk / wSum);
    ath.actRun.setEffectiveWeight(wRun / wSum);
    ath.actIdle.setEffectiveTimeScale(1.0);
    ath.actWalk.setEffectiveTimeScale(clamp(spd / 1.55, 0.65, 2.1));
    ath.actRun.setEffectiveTimeScale(clamp(spd / 3.95, 0.75, 1.85));
    ath.mixer.update(dt);
    ath.driverRoot.updateMatrixWorld(true);

    retargetMixamoLimb(ath, 'mixamorigHips', 'mixamorigSpine2', 'spine_01', 'spine_03', 0.55);
    retargetMixamoLimb(ath, 'mixamorigLeftUpLeg', 'mixamorigLeftLeg', 'thigh_l', 'calf_l', 1.0);
    retargetMixamoLimb(ath, 'mixamorigLeftLeg', 'mixamorigLeftFoot', 'calf_l', 'foot_l', 1.0);
    retargetMixamoLimb(ath, 'mixamorigRightUpLeg', 'mixamorigRightLeg', 'thigh_r', 'calf_r', 1.0);
    retargetMixamoLimb(ath, 'mixamorigRightLeg', 'mixamorigRightFoot', 'calf_r', 'foot_r', 1.0);
    retargetMixamoLimb(ath, 'mixamorigLeftArm', 'mixamorigLeftForeArm', 'upperarm_l', 'lowerarm_l', 0.9);
    retargetMixamoLimb(ath, 'mixamorigLeftForeArm', 'mixamorigLeftHand', 'lowerarm_l', 'hand_l', 0.9);
    retargetMixamoLimb(ath, 'mixamorigRightArm', 'mixamorigRightForeArm', 'upperarm_r', 'lowerarm_r', 0.9);
    retargetMixamoLimb(ath, 'mixamorigRightForeArm', 'mixamorigRightHand', 'lowerarm_r', 'hand_r', 0.9);
  }

  curlFingers(ath, fingerCurl);

  // 5. Silky-smooth frame-to-frame per-bone quaternion slerp across all state transitions!
  if (!ath.initializedQuats) {
    for (let i = 0; i < ath.boneList.length; i++) {
      ath.prevQuats[i].copy(ath.boneList[i].quaternion);
    }
    ath.initializedQuats = true;
  } else {
    const slerpAlpha = 1 - Math.exp(-dt * 18);
    for (let i = 0; i < ath.boneList.length; i++) {
      ath.prevQuats[i].slerp(ath.boneList[i].quaternion, slerpAlpha);
      ath.boneList[i].quaternion.copy(ath.prevQuats[i]);
    }
  }

  if (pitchFlipX > 0.001) {
    ath.root.rotation.x = pitchFlipX;
  }

  if (p.y <= 0.05 && p.action !== 'dunk' && p.action !== 'oopCatch') {
    groundSneakers(ath, 0);
  } else {
    ath.root.updateMatrixWorld(true);
  }

  // 6. Compute exact 3D world-space basketball position synced to the athlete's real mocap hand!
  let handBallWorldPos: THREE.Vector3 | null = null;
  if (p.hasBall) {
    ath.root.updateMatrixWorld(true);
    if (ballMode === 'dribble' && ath.bones['hand_r']) {
      ath.bones['hand_r'].getWorldPosition(_ballOut);
      const u = (((p.dribblePhase % Math.PI) + Math.PI) % Math.PI) / Math.PI;
      const bounce = Math.sin(u * Math.PI);
      // Bounce naturally between hardwood (BALL_RADIUS) and just beneath the real mocap right hand!
      const handTop = Math.max(BALL_RADIUS + 0.14, _ballOut.y - 0.12);
      _ballOut.y = lerp(BALL_RADIUS, handTop, bounce);
      _ballOut.x += Math.sin(finalYaw) * 0.08;
      _ballOut.z += Math.cos(finalYaw) * 0.08;
      handBallWorldPos = _ballOut.clone();
    } else if ((useTwoHandBall || ballMode === 'two_hand') && ath.bones['hand_l'] && ath.bones['hand_r']) {
      ath.bones['hand_l'].getWorldPosition(_pA);
      ath.bones['hand_r'].getWorldPosition(_pB);
      handBallWorldPos = _pA.clone().lerp(_pB, 0.5);
      handBallWorldPos.y += 0.08;
    } else if (ath.bones['hand_r']) {
      ath.bones['hand_r'].getWorldPosition(_ballOut);
      _ballOut.y += 0.1;
      _ballOut.x += Math.sin(finalYaw) * 0.04;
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
