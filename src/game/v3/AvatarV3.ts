import * as THREE from 'three';
import {
  BONE_NAMES,
  type RigParams,
  type SolvedFrames,
  createFrameArray,
  createPose,
  solveRigPose,
} from './RigV3';

interface PackedGroup {
  n: number;
  pb: [[number, number, number], [number, number, number]];
  pos: string;
  nor: string;
  bone: string;
  wt: string;
  uv: string;
  idx: string;
  mat: {
    map?: string;
    nmap?: string | null;
    rough?: number;
    alpha?: boolean;
  };
}

export interface PackedAvatar {
  rig: RigParams;
  groups: Record<string, PackedGroup>;
}

export interface AvatarV3Instance {
  id: string;
  rig: RigParams;
  size: number;
  container: THREE.Group;
  bodyGroup: THREE.Group;
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  fireRingMesh: THREE.Mesh;
  fireRingMat: THREE.MeshBasicMaterial;
  applyFrames: (frames: SolvedFrames) => void;
  syncRings: (
    x: number,
    z: number,
    isUser: boolean,
    isPassTarget: boolean,
    isOnFire: boolean,
    isGB: boolean,
    time: number,
  ) => void;
}

function decodeB64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const texLoader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();

function loadCachedTex(file: string, isColor: boolean): THREE.Texture {
  const key = `${file}|${isColor ? 'c' : 'n'}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const tex = texLoader.load(`./assets/v3/textures/${file}`);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.flipY = true;
  texCache.set(key, tex);
  return tex;
}

function buildGroupGeometry(g: PackedGroup): THREE.BufferGeometry {
  const posBytes = decodeB64(g.pos);
  const posU16 = new Uint16Array(posBytes.buffer, posBytes.byteOffset, posBytes.byteLength / 2);
  const posF32 = new Float32Array(posU16.length);
  const [lo, hi] = g.pb;
  const span = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  for (let i = 0; i < posU16.length; i++) {
    const c = i % 3;
    posF32[i] = lo[c] + (posU16[i] / 65535) * span[c];
  }

  const norBytes = decodeB64(g.nor);
  const norI8 = new Int8Array(norBytes.buffer, norBytes.byteOffset, norBytes.byteLength);
  const norF32 = new Float32Array(norI8.length);
  for (let i = 0; i < norI8.length; i++) norF32[i] = norI8[i] / 127;

  const uvBytes = decodeB64(g.uv);
  const uvU16 = new Uint16Array(uvBytes.buffer, uvBytes.byteOffset, uvBytes.byteLength / 2);
  const uvF32 = new Float32Array(uvU16.length);
  for (let i = 0; i < uvU16.length; i++) uvF32[i] = uvU16[i] / 65535;

  const boneU8 = decodeB64(g.bone);
  const skinIdx = new Uint16Array(boneU8.length);
  for (let i = 0; i < boneU8.length; i++) skinIdx[i] = boneU8[i];

  const wtU8 = decodeB64(g.wt);
  const skinWt = new Float32Array(wtU8.length);
  for (let i = 0; i < wtU8.length; i++) skinWt[i] = wtU8[i] / 255;

  const idxBytes = decodeB64(g.idx);
  const idxU16 = new Uint16Array(idxBytes.buffer, idxBytes.byteOffset, idxBytes.byteLength / 2);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posF32, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norF32, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvF32, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIdx, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWt, 4));
  geo.setIndex(new THREE.BufferAttribute(idxU16, 1));
  return geo;
}

export function instantiatePackedAvatar(
  id: string,
  packed: PackedAvatar,
  scene: THREE.Scene,
  withRings = true,
): AvatarV3Instance {
  const container = new THREE.Group();
  const bodyGroup = new THREE.Group();
  container.add(bodyGroup);

  // Build flat 43-bone world-space rig skeleton (exact bind matrices from RigV3 bind pose!)
  const bindFrames = createFrameArray();
  solveRigPose(createPose(), packed.rig, bindFrames);
  const bones: THREE.Bone[] = [];
  const boneInverses: THREE.Matrix4[] = [];

  for (let i = 0; i < BONE_NAMES.length; i++) {
    const bone = new THREE.Bone();
    bone.name = BONE_NAMES[i];
    bone.matrixAutoUpdate = false;
    bone.matrix.copy(bindFrames[i]);
    bone.matrixWorld.copy(bindFrames[i]);
    bodyGroup.add(bone);
    bones.push(bone);
    boneInverses.push(bindFrames[i].clone().invert());
  }

  const skeleton = new THREE.Skeleton(bones, boneInverses);
  const identityBind = new THREE.Matrix4();

  for (const [kind, grp] of Object.entries(packed.groups)) {
    const geo = buildGroupGeometry(grp);
    const matOpts: THREE.MeshStandardMaterialParameters = {
      color: 0xffffff,
      roughness: grp.mat.rough ?? 0.78,
      metalness: 0.03,
      envMapIntensity: kind === 'head' ? 0.65 : 0.78,
    };
    if (grp.mat.map) matOpts.map = loadCachedTex(grp.mat.map, true);
    if (grp.mat.nmap) {
      matOpts.normalMap = loadCachedTex(grp.mat.nmap, false);
      matOpts.normalScale = new THREE.Vector2(0.85, 0.85);
    }
    if (grp.mat.alpha) {
      matOpts.alphaTest = 0.34;
      matOpts.side = THREE.DoubleSide;
    }

    const mat = new THREE.MeshStandardMaterial(matOpts);
    const sm = new THREE.SkinnedMesh(geo, mat);
    sm.bind(skeleton, identityBind);
    sm.castShadow = !grp.mat.alpha;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    bodyGroup.add(sm);
  }

  const size = packed.rig.tall ?? 1.0;
  bodyGroup.scale.setScalar(size);
  scene.add(container);

  // Underfoot user-control / pass-target + ON FIRE! glow rings
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 36), ringMat);
  ringMesh.rotation.x = -Math.PI * 0.5;
  ringMesh.position.y = 0.024;
  ringMesh.visible = false;
  if (withRings) scene.add(ringMesh);

  const fireRingMat = new THREE.MeshBasicMaterial({
    color: 0xff6214,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const fireRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.78, 36), fireRingMat);
  fireRingMesh.rotation.x = -Math.PI * 0.5;
  fireRingMesh.position.y = 0.032;
  fireRingMesh.visible = false;
  if (withRings) scene.add(fireRingMesh);

  return {
    id,
    rig: packed.rig,
    size,
    container,
    bodyGroup,
    bones,
    skeleton,
    ringMesh,
    ringMat,
    fireRingMesh,
    fireRingMat,
    applyFrames(frames: SolvedFrames) {
      for (let i = 0; i < bones.length; i++) {
        bones[i].matrix.copy(frames[i]);
      }
      bodyGroup.updateMatrixWorld(true);
    },
    syncRings(x, z, isUser, isPassTarget, isOnFire, isGB, time) {
      if (!withRings) return;
      if (isUser || isPassTarget) {
        ringMesh.visible = true;
        ringMesh.position.set(x, 0.024, z);
        ringMat.color.setHex(isUser ? 0xf5b52e : 0x38bdf8);
        const pulse = 1 + Math.sin(time * 7.5) * 0.055;
        ringMesh.scale.set(pulse, pulse, 1);
      } else {
        ringMesh.visible = false;
      }
      if (isOnFire || isGB) {
        fireRingMesh.visible = true;
        fireRingMesh.position.set(x, 0.032, z);
        fireRingMat.color.setHex(isGB ? 0x38bdf8 : 0xff5a12);
        const pulse = 1 + Math.sin(time * 12) * 0.14;
        fireRingMesh.scale.set(pulse, pulse, 1);
      } else {
        fireRingMesh.visible = false;
      }
    },
  };
}

export async function loadPackedAvatar(id: string): Promise<PackedAvatar> {
  const res = await fetch(`./assets/v3/avatars/${id}.json`);
  if (!res.ok) throw new Error(`Failed to load avatar ${id}`);
  return (await res.json()) as PackedAvatar;
}

export async function loadPackedCrowd(): Promise<PackedAvatar[]> {
  const res = await fetch('./assets/v3/avatars/crowd.json');
  if (!res.ok) throw new Error('Failed to load crowd avatars');
  return (await res.json()) as PackedAvatar[];
}
