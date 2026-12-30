import * as THREE from 'three';

/**
 * Unified 43-bone target-space 3D basketball skeleton.
 * A pose is a flat 66-float array of world/character targets (pelvis, spine/neck,
 * shoulder/hip axes, head look/up, left/right hand targets + elbow poles + palm normals +
 * finger dirs, left/right ankle targets + knee poles + toe dirs, finger curl & spread).
 * Shared identically by the Rocketbox avatar baker, CMU motion-matching baker, and 60 FPS runtime.
 */
export const POSE_FIELDS = [
  'pel', 'neck', 'sho', 'hip', 'hd', 'hu',
  'aLt', 'aLp', 'aLn', 'aLd',
  'aRt', 'aRp', 'aRn', 'aRd',
  'lLt', 'lLp', 'lLd',
  'lRt', 'lRp', 'lRd',
  'curl', 'spr',
] as const;

export type PoseField = (typeof POSE_FIELDS)[number];

export const OFF: Record<PoseField, number> = {} as Record<PoseField, number>;
POSE_FIELDS.forEach((f, i) => {
  OFF[f] = i * 3;
});

export const POSE_SIZE = POSE_FIELDS.length * 3; // 66 floats (60 spatial + 6 finger curl/spread)
export const POSE_SPATIAL_N = OFF.curl; // 60 floats baked in motion database

export const BONE_NAMES: string[] = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'clavL', 'armL', 'foreL', 'handL', 'wristL',
  'clavR', 'armR', 'foreR', 'handR', 'wristR',
  'thighL', 'calfL', 'footL', 'cuffL',
  'thighR', 'calfR', 'footR', 'cuffR',
];
for (const side of ['L', 'R']) {
  for (const k of ['f0', 'f1', 'f2', 'f3', 'th']) {
    BONE_NAMES.push(`${k}a${side}`, `${k}b${side}`);
  }
}

export const BONE_INDEX: Record<string, number> = {};
BONE_NAMES.forEach((b, i) => {
  BONE_INDEX[b] = i;
});

export const RIG_LEN = {
  neck: 0.56,
  arm: 0.325,
  fore: 0.3,
  thigh: 0.47,
  calf: 0.47,
  ankle: 0.105,
  stand: 0.98,
} as const;

export interface RigParams {
  W: number;
  S?: number;
  K?: number;
  hands?: number;
  tall?: number;
}

export const BIND_POSE_DEF: Record<PoseField, [number, number, number]> = {
  pel: [0, 1.06, 0],
  neck: [0, 0.56, 0.02],
  sho: [1, 0, 0],
  hip: [1, 0, 0],
  hd: [0, 0, 1],
  hu: [0, 1, 0],
  aLt: [0.715, 0.13, 0.03],
  aLp: [0.1, -0.1, -1],
  aLn: [-0.5, -0.8, 0.15],
  aLd: [0, 0, 0],
  aRt: [-0.715, 0.13, 0.03],
  aRp: [-0.1, -0.1, -1],
  aRn: [0.5, -0.8, 0.15],
  aRd: [0, 0, 0],
  lLt: [0.165, 0.105, 0],
  lLp: [0.12, 0, 1],
  lLd: [0.16, 0, 1],
  lRt: [-0.165, 0.105, 0],
  lRp: [-0.12, 0, 1],
  lRd: [-0.16, 0, 1],
  curl: [0.18, 0.18, 0],
  spr: [0.75, 0.75, 0],
};

export const HAND_SPEC = {
  // [x toward thumb, y along fingers, z out of palm, nearLen, farLen, splayRad]
  fingers: [
    [0.0325, 0.089, 0, 0.041, 0.038, 0.1],
    [0.0108, 0.0935, -0.001, 0.045, 0.042, 0.02],
    [-0.0108, 0.09, -0.001, 0.042, 0.039, -0.07],
    [-0.0315, 0.081, 0.001, 0.034, 0.031, -0.18],
  ] as const,
  thumb: [[0.021, 0.022, 0.006] as const, 0.047, 0.05] as const,
  scale: (rig: RigParams): number => 1.12 * (rig.hands ?? 1),
};

export function createPose(def?: Partial<Record<PoseField, [number, number, number]>>, base?: Float32Array): Float32Array {
  const p = base ? Float32Array.from(base) : new Float32Array(POSE_SIZE);
  if (!base) {
    for (const k of POSE_FIELDS) p.set(BIND_POSE_DEF[k], OFF[k]);
  }
  if (def) {
    for (const k in def) {
      const val = def[k as PoseField];
      if (val) p.set(val, OFF[k as PoseField]);
    }
  }
  return p;
}

export interface SolvedFrames extends Array<THREE.Matrix4> {
  joints?: {
    head: THREE.Vector3;
    handL: THREE.Vector3;
    handR: THREE.Vector3;
    footL: THREE.Vector3;
    footR: THREE.Vector3;
    pel: THREE.Vector3;
  };
}

export function createFrameArray(): SolvedFrames {
  const arr: SolvedFrames = Array.from({ length: BONE_NAMES.length }, () => new THREE.Matrix4());
  arr.joints = {
    head: new THREE.Vector3(),
    handL: new THREE.Vector3(),
    handR: new THREE.Vector3(),
    footL: new THREE.Vector3(),
    footR: new THREE.Vector3(),
    pel: new THREE.Vector3(),
  };
  return arr;
}

// Zero-GC scratch vector pool recycled every solve() call
const POOL = Array.from({ length: 760 }, () => new THREE.Vector3());
let poolIdx = 0;

function v(x = 0, y = 0, z = 0): THREE.Vector3 {
  return POOL[poolIdx++].set(x, y, z);
}
function getV(p: Float32Array, k: PoseField): THREE.Vector3 {
  const o = OFF[k];
  return v(p[o], p[o + 1], p[o + 2]);
}
function flatV(a: THREE.Vector3, n: THREE.Vector3): THREE.Vector3 {
  return a.addScaledVector(n, -a.dot(n));
}
function crossV(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3 {
  return v().crossVectors(a, b);
}
function mixV(a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 {
  return v().lerpVectors(a, b, t);
}
function basis(
  m: THREE.Matrix4,
  x: THREE.Vector3,
  y: THREE.Vector3,
  z: THREE.Vector3,
  o: THREE.Vector3,
): THREE.Matrix4 {
  return m.makeBasis(x, y, z).setPosition(o);
}
function aimM(m: THREE.Matrix4, o: THREE.Vector3, dir: THREE.Vector3, hint: THREE.Vector3): THREE.Matrix4 {
  const y = v().copy(dir).normalize();
  const z = flatV(v().copy(hint), y);
  if (z.lengthSq() < 1e-8) {
    z.set(y.y, y.z, y.x);
    flatV(z, y);
  }
  z.normalize();
  return m.makeBasis(crossV(y, z), y, z).setPosition(o);
}

function solveTorso(p: Float32Array) {
  const pel = getV(p, 'pel');
  const up = getV(p, 'neck').normalize();
  const shoDir = getV(p, 'sho').normalize();
  const sh = flatV(v().copy(shoDir), up).normalize();
  const fw = crossV(sh, up).normalize();
  return {
    pel,
    up,
    shoDir,
    sh,
    fw,
    at: (t: number, f = 0, s = 0) =>
      v().copy(pel).addScaledVector(up, t * RIG_LEN.neck).addScaledVector(fw, f).addScaledVector(sh, s),
  };
}

function solveArmLimb(p: Float32Array, sideIdx: 0 | 1, W: number, body: ReturnType<typeof solveTorso>) {
  const s = sideIdx ? -1 : 1;
  const c = sideIdx ? 'R' : 'L';
  const to = getV(p, `a${c}t` as PoseField).add(body.pel);
  const sj = body.at(0.9, -0.005).addScaledVector(body.shoDir, s * 0.205 * W);
  const lift = Math.max(0, Math.min(1, (to.y - sj.y) / 0.5));
  sj.addScaledVector(body.up, 0.06 * lift).addScaledVector(body.shoDir, -s * 0.03 * lift);

  const pole = getV(p, `a${c}p` as PoseField);
  const d = v().copy(to).sub(sj);
  let len = d.length();
  const reach = (RIG_LEN.arm + RIG_LEN.fore) * 0.995;
  if (len > reach) {
    d.multiplyScalar(reach / len);
    len = reach;
  }
  if (len < 0.12) {
    d.multiplyScalar(0.12 / (len || 1));
    len = d.length() || 0.12;
  }
  const u = v().copy(d).normalize();
  const x = (RIG_LEN.arm * RIG_LEN.arm - RIG_LEN.fore * RIG_LEN.fore + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, RIG_LEN.arm * RIG_LEN.arm - x * x));
  const po = flatV(v().copy(pole), u);
  if (po.lengthSq() < 1e-8) po.set(0, 0, -1), flatV(po, u);
  po.normalize();
  const mid = v().copy(sj).addScaledVector(u, x).addScaledVector(po, h);
  const end = v().copy(sj).add(d);
  return {
    sj,
    mid,
    end,
    u,
    po,
    ua: v().copy(mid).sub(sj).normalize(),
    fa: v().copy(end).sub(mid).normalize(),
  };
}

function solveHips(p: Float32Array, up: THREE.Vector3) {
  const hip = getV(p, 'hip').normalize();
  const hup = flatV(v(0, 1, 0).add(up), hip).normalize();
  return { hip, hup };
}

function solveLegLimb(
  p: Float32Array,
  sideIdx: 0 | 1,
  W: number,
  body: ReturnType<typeof solveTorso>,
  H: ReturnType<typeof solveHips>,
) {
  const s = sideIdx ? -1 : 1;
  const c = sideIdx ? 'R' : 'L';
  const to = getV(p, `l${c}t` as PoseField);
  const j = v().copy(body.pel).addScaledVector(H.hup, -0.045).addScaledVector(H.hip, s * 0.1 * W);
  const pole = getV(p, `l${c}p` as PoseField);
  const d = v().copy(to).sub(j);
  let len = d.length();
  const reach = (RIG_LEN.thigh + RIG_LEN.calf) * 0.998;
  if (len > reach) {
    d.multiplyScalar(reach / len);
    len = reach;
  }
  if (len < 0.3) {
    d.multiplyScalar(0.3 / (len || 1));
    len = 0.3;
  }
  const u = v().copy(d).normalize();
  const x = len * 0.5;
  const h = Math.sqrt(Math.max(0, RIG_LEN.thigh * RIG_LEN.thigh - x * x));
  const po = flatV(v().copy(pole), u);
  if (po.lengthSq() < 1e-8) po.set(0, 0, 1), flatV(po, u);
  po.normalize();
  const mid = v().copy(j).addScaledVector(u, x).addScaledVector(po, h);
  const end = v().copy(j).add(d);
  return {
    to,
    j,
    mid,
    end,
    po,
    th: v().copy(mid).sub(j).normalize(),
    sn: v().copy(end).sub(mid).normalize(),
  };
}

export function queryForearm(p: Float32Array, sideIdx: 0 | 1, W: number, out: Float32Array): Float32Array {
  poolIdx = 0;
  const a = solveArmLimb(p, sideIdx, W, solveTorso(p));
  const n = crossV(a.po, a.u).multiplyScalar(sideIdx ? -1 : 1).normalize();
  flatV(n, a.fa).normalize();
  out[0] = a.fa.x;
  out[1] = a.fa.y;
  out[2] = a.fa.z;
  out[3] = n.x;
  out[4] = n.y;
  out[5] = n.z;
  return out;
}

export function solveRigPose(p: Float32Array, rig: RigParams, out: SolvedFrames): SolvedFrames {
  poolIdx = 0;
  const W = rig.W || 1;
  const S = rig.S || W;
  const K = rig.K || 1.06;
  const body = solveTorso(p);
  const { pel, up, shoDir, sh, fw, at } = body;
  const neck = v().copy(up).multiplyScalar(RIG_LEN.neck).add(pel);
  const H = solveHips(p, up);
  const { hip, hup } = H;
  const hf = crossV(hip, hup).normalize();

  basis(out[BONE_INDEX.hips], hip, hup, hf, pel);
  const ms = mixV(hip, sh, 0.5).normalize();
  const mu = flatV(mixV(hup, up, 0.6), ms).normalize();
  basis(out[BONE_INDEX.spine], ms, mu, crossV(ms, mu), at(0.25));
  basis(out[BONE_INDEX.chest], sh, up, fw, at(0.6));

  const hu = getV(p, 'hu').normalize();
  const hd = flatV(getV(p, 'hd'), hu).normalize();
  const hx = crossV(hu, hd);
  const hc = v().copy(neck).addScaledVector(up, 0.03).addScaledVector(hu, 0.125 * K).addScaledVector(hd, 0.022);
  basis(out[BONE_INDEX.head], hx, hu, hd, hc);
  const nx = mixV(sh, hx, 0.5).normalize();
  const nu = flatV(mixV(up, hu, 0.5), nx).normalize();
  basis(out[BONE_INDEX.neck], nx, nu, crossV(nx, nu), at(1.0));

  if (out.joints) {
    out.joints.head.copy(hc);
    out.joints.pel.copy(pel);
  }

  // Arms + articulated fingers
  const hk = HAND_SPEC.scale(rig);
  for (const sideIdx of [0, 1] as const) {
    const s = sideIdx ? -1 : 1;
    const c = sideIdx ? 'R' : 'L';
    const a = solveArmLimb(p, sideIdx, S, body);

    const clavStart = at(0.92, 0.015).addScaledVector(shoDir, s * 0.04 * S);
    aimM(out[BONE_INDEX[`clav${c}`]], clavStart, v().copy(a.sj).sub(clavStart), fw);
    const inner = v().copy(a.po).negate();
    aimM(out[BONE_INDEX[`arm${c}`]], a.sj, a.ua, inner);
    aimM(out[BONE_INDEX[`fore${c}`]], a.mid, a.fa, inner);

    // Palm orientation (aLn/aRn = palm normal, aLd/aRd = finger direction; if finger dir is 0, continue forearm)
    const rawN = getV(p, `a${c}n` as PoseField);
    const rawD = getV(p, `a${c}d` as PoseField);
    const handD = rawD.lengthSq() > 1e-4 ? v().copy(rawD).normalize() : v().copy(a.fa);
    const palm = flatV(v().copy(rawN), handD);
    if (palm.lengthSq() < 1e-6) {
      palm.copy(crossV(a.po, a.u).multiplyScalar(sideIdx ? -1 : 1));
      flatV(palm, handD);
    }
    palm.normalize();
    const hxAxis = crossV(handD, palm).multiplyScalar(s).normalize();
    // Smooth wrist twist halfway between forearm and hand
    const wPalm = mixV(inner, palm, 0.55).normalize();
    const wPos = mixV(a.mid, a.end, 0.72);
    aimM(out[BONE_INDEX[`wrist${c}`]], wPos, a.fa, wPalm);
    basis(out[BONE_INDEX[`hand${c}`]], hxAxis, handD, palm, a.end);

    if (out.joints) {
      (sideIdx ? out.joints.handR : out.joints.handL).copy(a.end);
    }

    // 4 Fingers + Thumb (curled & spread cleanly around ball or relaxed!)
    const curl = Math.max(0, Math.min(1.4, p[OFF.curl + sideIdx] ?? 0.35));
    const spr = Math.max(0, Math.min(1.2, p[OFF.spr + sideIdx] ?? 0.5));
    for (let k = 0; k < 4; k++) {
      const [fx, fy, fz, l1, l2, splay] = HAND_SPEC.fingers[k];
      const basePos = v()
        .copy(a.end)
        .addScaledVector(hxAxis, fx * hk)
        .addScaledVector(handD, fy * hk)
        .addScaledVector(palm, fz * hk);
      const ang = splay * spr;
      const d0 = v().copy(handD).multiplyScalar(Math.cos(ang)).addScaledVector(hxAxis, Math.sin(ang));
      const c1 = curl * 0.82;
      const d1 = v().copy(d0).multiplyScalar(Math.cos(c1)).addScaledVector(palm, Math.sin(c1)).normalize();
      const n1 = v().copy(palm).multiplyScalar(Math.cos(c1)).addScaledVector(d0, -Math.sin(c1)).normalize();
      aimM(out[BONE_INDEX[`f${k}a${c}`]], basePos, d1, n1);

      const midPos = v().copy(basePos).addScaledVector(d1, l1 * hk);
      const c2 = curl * 1.1;
      const d2 = v().copy(d1).multiplyScalar(Math.cos(c2)).addScaledVector(n1, Math.sin(c2)).normalize();
      const n2 = v().copy(n1).multiplyScalar(Math.cos(c2)).addScaledVector(d1, -Math.sin(c2)).normalize();
      aimM(out[BONE_INDEX[`f${k}b${c}`]], midPos, d2, n2);
      void l2;
    }
    // Thumb
    const [[tx, ty, tz], tl1] = HAND_SPEC.thumb;
    const tBase = v()
      .copy(a.end)
      .addScaledVector(hxAxis, tx * hk)
      .addScaledVector(handD, ty * hk)
      .addScaledVector(palm, tz * hk);
    const td1 = v()
      .copy(hxAxis)
      .multiplyScalar(0.62 + spr * 0.18)
      .addScaledVector(handD, 0.58)
      .addScaledVector(palm, 0.28 + curl * 0.35)
      .normalize();
    const tn1 = flatV(v().copy(palm).addScaledVector(hxAxis, -0.4), td1).normalize();
    aimM(out[BONE_INDEX[`tha${c}`]], tBase, td1, tn1);
    const tMid = v().copy(tBase).addScaledVector(td1, tl1 * hk);
    const td2 = v().copy(td1).multiplyScalar(Math.cos(curl * 0.55)).addScaledVector(tn1, Math.sin(curl * 0.55)).normalize();
    aimM(out[BONE_INDEX[`thb${c}`]], tMid, td2, tn1);
  }

  // Legs + ankles + cuffs
  for (const sideIdx of [0, 1] as const) {
    const c = sideIdx ? 'R' : 'L';
    const l = solveLegLimb(p, sideIdx, W, body, H);
    aimM(out[BONE_INDEX[`thigh${c}`]], l.j, l.th, l.po);
    aimM(out[BONE_INDEX[`calf${c}`]], l.mid, l.sn, l.po);
    const cuffPos = mixV(l.mid, l.end, 0.72);
    aimM(out[BONE_INDEX[`cuff${c}`]], cuffPos, l.sn, l.po);

    const toeRaw = getV(p, `l${c}d` as PoseField);
    const footZ = v(toeRaw.x, toeRaw.y, toeRaw.z);
    if (footZ.lengthSq() < 1e-6) footZ.copy(l.po);
    footZ.normalize();
    const upHint = v(0, 1, 0).addScaledVector(l.sn, -0.35).normalize();
    const footY = flatV(upHint, footZ);
    if (footY.lengthSq() < 1e-6) footY.set(0, 1, 0);
    footY.normalize();
    const footX = crossV(footY, footZ).normalize();
    basis(out[BONE_INDEX[`foot${c}`]], footX, footY, footZ, l.end);

    if (out.joints) {
      (sideIdx ? out.joints.footR : out.joints.footL).copy(l.end);
    }
  }

  return out;
}
