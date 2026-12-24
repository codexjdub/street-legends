import * as THREE from 'three';
import type { Athlete3DInstance } from './Athlete3D';

export type CmuClipName =
  | 'dribbleRun'
  | 'crossover'
  | 'spin'
  | 'defense'
  | 'drive'
  | 'jumpshot'
  | 'layupDunk'
  | 'twoFootJump';

interface RawCmuBankJson {
  version: number;
  credit: string;
  bones: string[];
  clips: Record<
    string,
    {
      source: string;
      fps: number;
      duration: number;
      frames: number[][];
    }
  >;
}

export interface BakedCmuClip {
  name: string;
  fps: number;
  duration: number;
  /** frames[frameIndex][boneIndex] = +Z-normalized world quaternion delta */
  frames: THREE.Quaternion[][];
}

export interface CmuMocapBank {
  bones: string[];
  clips: Partial<Record<CmuClipName, BakedCmuClip>>;
}

const _qDelta = new THREE.Quaternion();
const _qRoot = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();
const _qParent = new THREE.Quaternion();

/**
 * Loads the compact pre-baked 30 FPS CMU optical basketball motion bank (cmu_basketball.json)
 * and pre-allocates THREE.Quaternion frames once for zero-allocation 60 FPS playback.
 */
export async function loadCmuMocapBank(url: string): Promise<CmuMocapBank | null> {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const raw = (await resp.json()) as RawCmuBankJson;
    const boneCount = raw.bones.length;
    const clips: Partial<Record<CmuClipName, BakedCmuClip>> = {};

    for (const [name, clipData] of Object.entries(raw.clips)) {
      const frames: THREE.Quaternion[][] = [];
      for (const flat of clipData.frames) {
        const frameQ: THREE.Quaternion[] = new Array(boneCount);
        for (let bi = 0; bi < boneCount; bi++) {
          const o = bi * 4;
          frameQ[bi] = new THREE.Quaternion(flat[o], flat[o + 1], flat[o + 2], flat[o + 3]).normalize();
        }
        frames.push(frameQ);
      }
      clips[name as CmuClipName] = {
        name,
        fps: clipData.fps,
        duration: clipData.duration,
        frames,
      };
    }

    return { bones: raw.bones, clips };
  } catch {
    return null;
  }
}

/**
 * Samples a real CMU optical motion-capture clip at normalized time u in [0, 1]
 * and transfers full-3D quaternion deltas onto athlete.glb in strict parent-to-child order.
 */
export function applyCmuClipPose(
  bank: CmuMocapBank,
  clipName: CmuClipName,
  normU: number,
  ath: Athlete3DInstance,
  pingPong = false,
): boolean {
  const clip = bank.clips[clipName];
  if (!clip || clip.frames.length < 2) return false;

  let u = normU;
  if (pingPong) {
    const cyc = ((u % 2) + 2) % 2;
    u = cyc <= 1 ? cyc : 2 - cyc;
  } else {
    u = Math.max(0, Math.min(1, u));
  }

  const maxIdx = clip.frames.length - 1;
  const fPos = u * maxIdx;
  const idx0 = Math.min(maxIdx, Math.floor(fPos));
  const idx1 = Math.min(maxIdx, idx0 + 1);
  const frac = fPos - idx0;

  const f0 = clip.frames[idx0];
  const f1 = clip.frames[idx1];

  ath.root.updateMatrixWorld(true);
  ath.root.getWorldQuaternion(_qRoot);

  const boneNames = bank.bones;
  for (let i = 0; i < boneNames.length; i++) {
    const dstName = boneNames[i];
    const db = ath.bones[dstName];
    const dstTpose = ath.dstTposeWorldQ[dstName];
    if (!db || !db.parent || !dstTpose) continue;

    _qDelta.copy(f0[i]).slerp(f1[i], frac);
    _qTarget.copy(_qRoot).multiply(_qDelta).multiply(dstTpose);

    db.parent.getWorldQuaternion(_qParent);
    db.quaternion.copy(_qParent).invert().multiply(_qTarget);
    db.updateMatrixWorld(true);
  }
  return true;
}
