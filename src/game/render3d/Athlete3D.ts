import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export interface Athlete3DArchetype {
  id: string;
  name: string;
  team: 0 | 1;
  num: string;
  word: string;
  headCol: number;
  skin: string;
  jersey: string;
  trim: string;
  shorts: string;
  shortsStripe: string;
  shoe: string;
  shoeAcc: string;
  shoeSole: string;
  sy: number;
  sxz: number;
  upperBulk: number;
  armBulk: number;
  armSleeve: 'none' | 'r' | 'l' | 'elbow_r' | 'forearms';
  kneeSleeve: 'none' | 'l' | 'r' | 'tights';
  bicepBands: boolean;
}

export const ATHLETE_3D_ARCHETYPES: Record<string, Athlete3DArchetype> = {
  silk: {
    id: 'silk',
    name: 'SILK',
    team: 0,
    num: '1',
    word: 'RUCKER',
    headCol: 1,
    skin: '#9a5d3e',
    jersey: '#171b27',
    trim: '#f5b52e',
    shorts: '#f0ac22',
    shortsStripe: '#171b27',
    shoe: '#f4f0e8',
    shoeAcc: '#f5b52e',
    shoeSole: '#1a1d26',
    sy: 0.94,
    sxz: 0.94,
    upperBulk: 0.88,
    armBulk: 0.85,
    armSleeve: 'r',
    kneeSleeve: 'none',
    bicepBands: false,
  },
  stretch: {
    id: 'stretch',
    name: 'STRETCH',
    team: 0,
    num: '7',
    word: 'RUCKER',
    headCol: 0,
    skin: '#965c42',
    jersey: '#171b27',
    trim: '#f5b52e',
    shorts: '#f0ac22',
    shortsStripe: '#171b27',
    shoe: '#f5b52e',
    shoeAcc: '#151822',
    shoeSole: '#f4f0e8',
    sy: 1.11,
    sxz: 0.96,
    upperBulk: 1.0,
    armBulk: 0.9,
    armSleeve: 'forearms',
    kneeSleeve: 'l',
    bicepBands: false,
  },
  brickhouse: {
    id: 'brickhouse',
    name: 'BRICKHOUSE',
    team: 0,
    num: '34',
    word: 'RUCKER',
    headCol: 2,
    skin: '#96593e',
    jersey: '#171b27',
    trim: '#f5b52e',
    shorts: '#161924',
    shortsStripe: '#f5b52e',
    shoe: '#181b24',
    shoeAcc: '#f5b52e',
    shoeSole: '#f5f2ea',
    sy: 1.04,
    sxz: 1.13,
    upperBulk: 1.48,
    armBulk: 1.56,
    armSleeve: 'none',
    kneeSleeve: 'tights',
    bicepBands: true,
  },
  bonafide: {
    id: 'bonafide',
    name: 'BONAFIDE',
    team: 1,
    num: '3',
    word: 'BLACKTOP',
    headCol: 4,
    skin: '#c27a4f',
    jersey: '#f4f1ea',
    trim: '#d92232',
    shorts: '#d92232',
    shortsStripe: '#f4f1ea',
    shoe: '#d92232',
    shoeAcc: '#f4f1ea',
    shoeSole: '#181a24',
    sy: 0.95,
    sxz: 0.95,
    upperBulk: 0.9,
    armBulk: 0.85,
    armSleeve: 'l',
    kneeSleeve: 'none',
    bicepBands: false,
  },
  treysmooth: {
    id: 'treysmooth',
    name: 'TREY',
    team: 1,
    num: '11',
    word: 'BLACKTOP',
    headCol: 3,
    skin: '#bd7a50',
    jersey: '#f4f1ea',
    trim: '#d92232',
    shorts: '#d92232',
    shortsStripe: '#f4f1ea',
    shoe: '#f4f1ea',
    shoeAcc: '#d92232',
    shoeSole: '#181a24',
    sy: 1.03,
    sxz: 1.01,
    upperBulk: 1.12,
    armBulk: 1.06,
    armSleeve: 'elbow_r',
    kneeSleeve: 'r',
    bicepBands: false,
  },
  djtitan: {
    id: 'djtitan',
    name: 'TITAN',
    team: 1,
    num: '34',
    word: 'BLACKTOP',
    headCol: 5,
    skin: '#94583f',
    jersey: '#f4f1ea',
    trim: '#d92232',
    shorts: '#191d28',
    shortsStripe: '#d92232',
    shoe: '#191d28',
    shoeAcc: '#d92232',
    shoeSole: '#f4f1ea',
    sy: 1.09,
    sxz: 1.15,
    upperBulk: 1.54,
    armBulk: 1.62,
    armSleeve: 'none',
    kneeSleeve: 'tights',
    bicepBands: true,
  },
};

export interface Athlete3DInstance {
  profile: Athlete3DArchetype;
  container: THREE.Group;
  root: THREE.Object3D;
  bones: Record<string, THREE.Bone>;
  boneList: THREE.Bone[];
  restQuats: THREE.Quaternion[];
  prevQuats: THREE.Quaternion[];
  initializedQuats: boolean;
  headSprite: THREE.Sprite;
  headMat: THREE.SpriteMaterial;
  headTexNormal: THREE.CanvasTexture;
  headTexRoar: THREE.CanvasTexture;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  fireRingMesh: THREE.Mesh;
  fireRingMat: THREE.MeshBasicMaterial;
  driverRoot: THREE.Object3D;
  driverBones: Record<string, THREE.Bone>;
  mixer: THREE.AnimationMixer;
  actIdle: THREE.AnimationAction;
  actWalk: THREE.AnimationAction;
  actRun: THREE.AnimationAction;
  facingYaw: number;
  speedSmooth: number;
  setExpression: (roar: boolean, bigHead: boolean, facingRight: boolean) => void;
  syncHeadAndRings: (
    floorX: number,
    floorZ: number,
    isUser: boolean,
    isPassTarget: boolean,
    isOnFire: boolean,
    isGB: boolean,
    time: number,
  ) => void;
}

let _meshBumpTex: THREE.CanvasTexture | null = null;
function getFabricBumpTex(): THREE.CanvasTexture {
  if (_meshBumpTex) return _meshBumpTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#909090';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 6) {
    for (let x = 0; x < 128; x += 6) {
      const ox = (y / 6) % 2 === 0 ? 0 : 3;
      g.fillStyle = '#404040';
      g.beginPath();
      g.arc((x + ox) % 128, y, 1.5, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  _meshBumpTex = tex;
  return tex;
}

function createJerseyTexture(p: Athlete3DArchetype): THREE.CanvasTexture {
  const W = 1024;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  g.fillStyle = p.jersey;
  g.fillRect(0, 0, W, H);

  g.fillStyle = p.team === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(20,24,38,0.045)';
  for (let y = 0; y < H; y += 8) {
    for (let x = 0; x < W; x += 8) {
      g.fillRect(x + ((y / 8) % 2) * 4, y, 2, 2);
    }
  }

  for (const su of [0.25, 0.75]) {
    const sx = su * W;
    g.fillStyle = p.trim;
    g.fillRect(sx - 44, 0, 88, H);
    g.fillStyle = p.team === 0 ? '#fff6dc' : '#181c28';
    g.fillRect(sx - 52, 0, 8, H);
    g.fillRect(sx + 44, 0, 8, H);
  }

  g.fillStyle = p.trim;
  g.fillRect(0, H - 36, W, 36);
  g.fillStyle = p.team === 0 ? '#fff6dc' : '#181c28';
  g.fillRect(0, H - 46, W, 10);
  g.fillStyle = p.trim;
  g.fillRect(0, 0, W, 34);

  const wordCol = p.team === 0 ? '#fff7e0' : '#181b28';
  const numCol = p.trim;
  const outlineCol = p.team === 0 ? '#0b0c12' : '#141722';

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';

  g.font = '900 56px Impact, "Arial Black", sans-serif';
  g.strokeStyle = outlineCol;
  g.lineWidth = 10;
  g.strokeText(p.word, W * 0.5, H * 0.36);
  g.fillStyle = wordCol;
  g.fillText(p.word, W * 0.5, H * 0.36);

  g.font = '900 205px Impact, "Arial Black", sans-serif';
  g.strokeStyle = outlineCol;
  g.lineWidth = 22;
  g.strokeText(p.num, W * 0.5, H * 0.58);
  g.strokeStyle = wordCol;
  g.lineWidth = 8;
  g.strokeText(p.num, W * 0.5, H * 0.58);
  g.fillStyle = numCol;
  g.fillText(p.num, W * 0.5, H * 0.58);

  for (const bx of [0, W]) {
    g.font = '900 44px Impact, "Arial Black", sans-serif';
    g.strokeStyle = outlineCol;
    g.lineWidth = 8;
    g.strokeText(p.name, bx, H * 0.3);
    g.fillStyle = wordCol;
    g.fillText(p.name, bx, H * 0.3);

    g.font = '900 230px Impact, "Arial Black", sans-serif';
    g.strokeStyle = outlineCol;
    g.lineWidth = 24;
    g.strokeText(p.num, bx, H * 0.56);
    g.strokeStyle = wordCol;
    g.lineWidth = 9;
    g.strokeText(p.num, bx, H * 0.56);
    g.fillStyle = numCol;
    g.fillText(p.num, bx, H * 0.56);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createShortsTexture(p: Athlete3DArchetype): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  g.fillStyle = p.shorts;
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 1);

  g.fillStyle = p.jersey;
  g.fillRect(0, 0, W, 56);
  g.fillStyle = p.trim;
  g.fillRect(0, 56, W, 12);

  for (const su of [0.25, 0.75]) {
    const sx = su * W;
    g.fillStyle = p.shortsStripe;
    g.fillRect(sx - 34, 68, 68, H - 68);
    g.fillStyle = '#f8f5ee';
    g.fillRect(sx - 40, 68, 6, H - 68);
    g.fillRect(sx + 34, 68, 6, H - 68);
  }

  g.fillStyle = p.trim;
  g.fillRect(0, H - 36, W, 36);
  g.fillStyle = '#f8f5ee';
  g.fillRect(0, H - 46, W, 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildSkinnedJersey(
  p: Athlete3DArchetype,
  skeleton: THREE.Skeleton,
  bindMatrix: THREE.Matrix4,
  boneIdxMap: Record<string, number>,
): THREE.SkinnedMesh {
  const segU = 38;
  const segV = 16;
  const yBot = 0.945;
  const yTop = 1.525;
  const bulk = p.upperBulk;

  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const jPelvis = boneIdxMap['pelvis'] ?? 0;
  const jSp1 = boneIdxMap['spine_01'] ?? jPelvis;
  const jSp2 = boneIdxMap['spine_02'] ?? jSp1;
  const jSp3 = boneIdxMap['spine_03'] ?? jSp2;

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const y = THREE.MathUtils.lerp(yBot, yTop, v);
    const chestExp = Math.sin(Math.min(1, Math.max(0, (v - 0.15) / 0.85)) * Math.PI * 0.72);
    const rx = (0.168 + 0.044 * chestExp) * (1.0 + (bulk - 1.0) * 0.16 * v);
    const rzFront = (0.15 + 0.03 * chestExp) * (1.0 + (bulk - 1.0) * 0.14 * v);
    const rzBack = (0.118 + 0.022 * chestExp) * (1.0 + (bulk - 1.0) * 0.1 * v);
    const zCenter = 0.024 + v * 0.008;
    const hemWave = (1 - v) * (1 - v) * 0.008;

    let wP = 0;
    let w1 = 0;
    let w2 = 0;
    let w3 = 0;
    if (v < 0.25) {
      const t = v / 0.25;
      wP = 1 - t;
      w1 = t;
    } else if (v < 0.55) {
      const t = (v - 0.25) / 0.3;
      w1 = 1 - t;
      w2 = t;
    } else {
      const t = Math.min(1, (v - 0.55) / 0.3);
      w2 = 1 - t;
      w3 = t;
    }

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const ang = (u - 0.5) * Math.PI * 2;
      const sx = Math.sin(ang);
      const cz = Math.cos(ang);
      const ripple = Math.sin(ang * 6.0) * hemWave;
      const px = sx * (rx + ripple);
      const rz = cz >= 0 ? rzFront : rzBack;
      const pz = zCenter + cz * (rz + ripple * 0.7);

      let py = y;
      if (v > 0.72 && cz > 0.25) {
        const neckFactor = Math.pow(Math.max(0, (cz - 0.25) / 0.75), 1.7) * Math.pow((v - 0.72) / 0.28, 1.3);
        py -= neckFactor * 0.115;
      }
      if (v > 0.78 && cz < -0.3) {
        const backNeck = Math.pow(Math.max(0, (-cz - 0.3) / 0.7), 1.8) * ((v - 0.78) / 0.22);
        py -= backNeck * 0.065;
      }
      const sideFactor = Math.max(0, (Math.abs(sx) - 0.72) / 0.28);
      if (v > 0.55 && sideFactor > 0) {
        const armDrop = Math.pow(sideFactor, 1.4) * ((v - 0.55) / 0.45);
        py -= armDrop * 0.195;
      }

      positions.push(px, py, pz);
      uvs.push(u, v);
      skinIndices.push(jPelvis, jSp1, jSp2, jSp3);
      skinWeights.push(wP, w1, w2, w3);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      const uMid = (iu + 0.5) / segU;
      const vMid = (iv + 0.5) / segV;
      const sx = Math.abs(Math.sin((uMid - 0.5) * Math.PI * 2));
      if (vMid > 0.66 && sx > 0.84) continue;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: createJerseyTexture(p),
    bumpMap: getFabricBumpTex(),
    bumpScale: 0.004,
    roughness: 0.72,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.bind(skeleton, bindMatrix);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function buildSkinnedBaggyShorts(
  p: Athlete3DArchetype,
  skeleton: THREE.Skeleton,
  bindMatrix: THREE.Matrix4,
  boneIdxMap: Record<string, number>,
): THREE.SkinnedMesh {
  const jPelvis = boneIdxMap['pelvis'] ?? 0;
  const jThighL = boneIdxMap['thigh_l'] ?? jPelvis;
  const jThighR = boneIdxMap['thigh_r'] ?? jPelvis;

  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const bulk = 1.0 + (p.upperBulk - 1.0) * 0.14;
  let vOffset = 0;

  // Waistband & hip drape
  const segU = 34;
  const segV = 7;
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const y = THREE.MathUtils.lerp(0.79, 1.025, v);
    const rx = THREE.MathUtils.lerp(0.212, 0.172, v) * bulk;
    const rzF = THREE.MathUtils.lerp(0.155, 0.148, v) * bulk;
    const rzB = THREE.MathUtils.lerp(0.142, 0.115, v) * bulk;
    const zC = 0.02;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const ang = (u - 0.5) * Math.PI * 2;
      const sx = Math.sin(ang);
      const cz = Math.cos(ang);
      const ripple = Math.sin(ang * 8.0) * 0.005 * (1 - v);
      const px = sx * (rx + ripple);
      const pz = zC + cz * ((cz >= 0 ? rzF : rzB) + ripple);

      const thighBlend = (1 - v) * 0.48;
      const wL = px > 0 ? thighBlend * Math.min(1, px / 0.08) : 0;
      const wR = px < 0 ? thighBlend * Math.min(1, -px / 0.08) : 0;
      const wP = Math.max(0, 1 - wL - wR);

      positions.push(px, y, pz);
      uvs.push(u, 0.55 + v * 0.45);
      skinIndices.push(jPelvis, jThighL, jThighR, 0);
      skinWeights.push(wP, wL, wR, 0);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = vOffset + iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  vOffset += (segV + 1) * (segU + 1);

  // Two separate wide baggy basketball shorts legs hanging cleanly to the knees!
  const legSegU = 22;
  const legSegV = 7;
  for (const side of [1, -1]) {
    const jThigh = side === 1 ? jThighL : jThighR;
    const cx = side * 0.112;
    const cz0 = 0.016;
    for (let iv = 0; iv <= legSegV; iv++) {
      const v = iv / legSegV;
      const y = THREE.MathUtils.lerp(0.535, 0.86, v);
      const rLeg = THREE.MathUtils.lerp(0.118, 0.112, v) * bulk;
      const wPelvis = Math.pow(v, 2.2) * 0.58;
      const wThigh = 1 - wPelvis;

      for (let iu = 0; iu <= legSegU; iu++) {
        const u = iu / legSegU;
        const ang = (u - 0.5) * Math.PI * 2;
        const sx = Math.sin(ang);
        const cz = Math.cos(ang);
        const pleat = Math.sin(ang * 5.0 + side) * 0.007 * (1 - v * 0.5);
        const innerTuck = sx * side < -0.25 ? 0.84 : 1.0;
        const px = cx + sx * (rLeg * innerTuck + pleat);
        const pz = cz0 + cz * (rLeg * 1.04 + pleat);

        const uTex =
          side === 1
            ? (0.25 + (ang - Math.PI * 0.5) / (Math.PI * 2) + 1) % 1
            : (0.75 + (ang + Math.PI * 0.5) / (Math.PI * 2) + 1) % 1;

        positions.push(px, y, pz);
        uvs.push(uTex, v * 0.56);
        skinIndices.push(jThigh, jPelvis, 0, 0);
        skinWeights.push(wThigh, wPelvis, 0, 0);
      }
    }
    for (let iv = 0; iv < legSegV; iv++) {
      for (let iu = 0; iu < legSegU; iu++) {
        const a = vOffset + iv * (legSegU + 1) + iu;
        const b = a + 1;
        const c = a + (legSegU + 1);
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    vOffset += (legSegV + 1) * (legSegU + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: createShortsTexture(p),
    bumpMap: getFabricBumpTex(),
    bumpScale: 0.0035,
    roughness: 0.62,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.bind(skeleton, bindMatrix);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function buildHighTopSneaker(p: Athlete3DArchetype, side: 1 | -1): THREE.Group {
  const g = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({ color: p.shoe, roughness: 0.36, metalness: 0.06 });
  const accMat = new THREE.MeshStandardMaterial({ color: p.shoeAcc, roughness: 0.32, metalness: 0.12 });
  const soleMat = new THREE.MeshStandardMaterial({ color: p.shoeSole, roughness: 0.72, metalness: 0.04 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.45 });

  function roundedFootShape(w: number, len: number, zShift: number): THREE.Shape {
    const s = new THREE.Shape();
    const hw = w * 0.5;
    const rF = hw * 0.92;
    const rB = hw * 0.86;
    const y0 = -len * 0.34 + zShift;
    const y1 = len * 0.66 + zShift;
    s.moveTo(-hw * 0.86, y0 + rB);
    s.quadraticCurveTo(-hw * 0.86, y0, 0, y0);
    s.quadraticCurveTo(hw * 0.86, y0, hw * 0.86, y0 + rB);
    s.quadraticCurveTo(hw * 1.02, (y0 + y1) * 0.55, hw * 0.92, y1 - rF);
    s.quadraticCurveTo(hw * 0.92, y1, 0, y1);
    s.quadraticCurveTo(-hw * 0.92, y1, -hw * 0.92, y1 - rF);
    s.quadraticCurveTo(-hw * 1.02, (y0 + y1) * 0.55, -hw * 0.86, y0 + rB);
    return s;
  }

  const soleGeo = new THREE.ExtrudeGeometry(roundedFootShape(0.106, 0.285, 0.01), {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  soleGeo.rotateX(Math.PI * 0.5);
  const outsole = new THREE.Mesh(soleGeo, soleMat);
  outsole.position.set(0, 0.018, 0);
  outsole.castShadow = true;
  g.add(outsole);

  const midGeo = new THREE.ExtrudeGeometry(roundedFootShape(0.102, 0.278, 0.01), {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  midGeo.rotateX(Math.PI * 0.5);
  const midsole = new THREE.Mesh(midGeo, whiteMat);
  midsole.position.set(0, 0.044, 0);
  midsole.castShadow = true;
  g.add(midsole);

  const airGeo = new THREE.ExtrudeGeometry(roundedFootShape(0.105, 0.14, -0.02), {
    depth: 0.012,
    bevelEnabled: false,
  });
  airGeo.rotateX(Math.PI * 0.5);
  const airPod = new THREE.Mesh(airGeo, accMat);
  airPod.position.set(0, 0.036, 0);
  g.add(airPod);

  const vamp = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 10), mainMat);
  vamp.scale.set(0.92, 0.68, 2.05);
  vamp.position.set(0, 0.072, 0.052);
  vamp.castShadow = true;
  g.add(vamp);

  const toeOverlay = new THREE.Mesh(new THREE.SphereGeometry(0.051, 14, 10), accMat);
  toeOverlay.scale.set(0.94, 0.54, 1.15);
  toeOverlay.position.set(0, 0.06, 0.132);
  g.add(toeOverlay);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.098, 14), mainMat);
  collar.position.set(0, 0.124, -0.024);
  collar.castShadow = true;
  g.add(collar);

  const collarPad = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.011, 8, 16), accMat);
  collarPad.rotation.x = Math.PI * 0.5;
  collarPad.position.set(0, 0.168, -0.024);
  g.add(collarPad);

  const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.055, 4, 8), accMat);
  tongue.scale.set(1.1, 1.0, 0.45);
  tongue.position.set(0, 0.136, 0.032);
  tongue.rotation.x = 0.34;
  g.add(tongue);

  for (let i = 0; i < 4; i++) {
    const lace = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.056, 3, 6), whiteMat);
    lace.rotation.z = Math.PI * 0.5;
    lace.position.set(0, 0.088 + i * 0.014, 0.112 - i * 0.021);
    g.add(lace);
  }

  g.rotation.y = side * 0.05;
  return g;
}

function attachLimbGear(p: Athlete3DArchetype, bones: Record<string, THREE.Bone>): void {
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.78 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: p.trim, roughness: 0.65 });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: p.team === 0 ? 0x161922 : 0xf4f1ea,
    roughness: 0.58,
  });
  const tightsMat = new THREE.MeshStandardMaterial({ color: 0x141722, roughness: 0.52 });

  for (const s of ['l', 'r'] as const) {
    const calf = bones[`calf_${s}`];
    if (!calf) continue;
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.16, 14), sockMat);
    sock.position.set(0, 0.34, 0);
    calf.add(sock);

    const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.053, 0.053, 0.016, 14), stripeMat);
    band1.position.set(0, 0.28, 0);
    calf.add(band1);

    if (p.kneeSleeve === 'tights') {
      const tight = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.29, 14), tightsMat);
      tight.position.set(0, 0.13, 0);
      calf.add(tight);
    } else if (p.kneeSleeve === s) {
      const kp = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.067, 0.14, 14), tightsMat);
      kp.position.set(0, 0.05, 0);
      calf.add(kp);
      const kpTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.014, 14), stripeMat);
      kpTrim.position.set(0, 0.115, 0);
      calf.add(kpTrim);
    }
  }

  if (p.armSleeve === 'r' || p.armSleeve === 'l') {
    const s = p.armSleeve;
    const ua = bones[`upperarm_${s}`];
    const la = bones[`lowerarm_${s}`];
    if (ua) {
      const sl1 = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.054, 0.2, 14), sleeveMat);
      sl1.position.set(0, 0.17, 0);
      ua.add(sl1);
      const topTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.016, 14), stripeMat);
      topTrim.position.set(0, 0.08, 0);
      ua.add(topTrim);
    }
    if (la) {
      const sl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.24, 14), sleeveMat);
      sl2.position.set(0, 0.12, 0);
      la.add(sl2);
      const botTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.016, 14), stripeMat);
      botTrim.position.set(0, 0.23, 0);
      la.add(botTrim);
    }
  } else if (p.armSleeve === 'elbow_r') {
    const la = bones['lowerarm_r'];
    if (la) {
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.05, 0.12, 14), stripeMat);
      sl.position.set(0, 0.04, 0);
      la.add(sl);
    }
  } else if (p.armSleeve === 'forearms') {
    for (const s of ['l', 'r'] as const) {
      const la = bones[`lowerarm_${s}`];
      if (la) {
        const wb = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.055, 14), stripeMat);
        wb.position.set(0, 0.19, 0);
        la.add(wb);
      }
    }
  }

  if (p.bicepBands) {
    for (const s of ['l', 'r'] as const) {
      const ua = bones[`upperarm_${s}`];
      if (ua) {
        const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.048, 14), stripeMat);
        bb.position.set(0, 0.14, 0);
        ua.add(bb);
      }
    }
  }
}

function createPBRSkinMaterial(p: Athlete3DArchetype, minY: number, height: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(p.skin),
    roughness: 0.44,
    metalness: 0.03,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMinY = { value: minY };
    shader.uniforms.uHeight = { value: height };
    shader.uniforms.uUpperBulk = { value: p.upperBulk };
    shader.uniforms.uArmBulk = { value: p.armBulk };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBindPos;
uniform float uMinY;
uniform float uHeight;
uniform float uUpperBulk;
uniform float uArmBulk;
`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBindPos = position;
        float yn = (position.y - uMinY) / uHeight;
        float ax = abs(position.x);
        if (yn > 0.878 || yn < 0.050) {
          transformed = vec3(0.0, yn > 0.5 ? uMinY + uHeight * 0.86 : uMinY + uHeight * 0.06, 0.0);
        } else {
          float upperBody = smoothstep(0.66, 0.78, yn) * (1.0 - smoothstep(0.83, 0.87, yn));
          transformed.x *= 1.0 + upperBody * (0.08 * uUpperBulk);
          float armZone = smoothstep(0.18, 0.25, ax) * (1.0 - smoothstep(0.45, 0.52, ax)) * smoothstep(0.50, 0.70, yn);
          float deltZone = smoothstep(0.16, 0.24, ax) * (1.0 - smoothstep(0.30, 0.36, ax)) * smoothstep(0.71, 0.79, yn);

          float underShorts = smoothstep(0.31, 0.36, yn) * (1.0 - smoothstep(0.54, 0.59, yn));
          float underJersey = smoothstep(0.54, 0.60, yn) * (1.0 - smoothstep(0.76, 0.81, yn)) * (1.0 - smoothstep(0.14, 0.19, ax));
          transformed -= normalize(objectNormal) * (underShorts * 0.026 + underJersey * 0.018);

          transformed += normalize(objectNormal) * (
            deltZone * (0.014 * uArmBulk) +
            armZone * (0.011 * uArmBulk)
          );
        }
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBindPos;
uniform float uMinY;
uniform float uHeight;
`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float ynFrag = (vBindPos.y - uMinY) / uHeight;
        float axFrag = abs(vBindPos.x);
        if (ynFrag > 0.876 || ynFrag < 0.052) discard;
        if (ynFrag > 0.345 && ynFrag < 0.535) discard;
        if (ynFrag >= 0.535 && ynFrag < 0.735 && axFrag < 0.145) discard;
        `,
      );
  };
  return mat;
}

function createHeadTexture(img: HTMLImageElement, headCol: number, isRoar: boolean): THREE.CanvasTexture {
  const cellW = img.width / 6;
  const cellH = img.height / 2;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.drawImage(img, headCol * cellW, (isRoar ? 1 : 0) * cellH, cellW, cellH, 0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const _pN = new THREE.Vector3();
const _pH = new THREE.Vector3();

export function create3DAthlete(
  profile: Athlete3DArchetype,
  athleteGltf: GLTF,
  mixamoGltf: GLTF,
  headImg: HTMLImageElement,
  minY: number,
  height: number,
  scene: THREE.Scene,
  driverScene: THREE.Scene,
  idx: number,
): Athlete3DInstance {
  const root = SkeletonUtils.clone(athleteGltf.scene);
  const bones: Record<string, THREE.Bone> = {};
  const boneList: THREE.Bone[] = [];
  let mainSkinned: THREE.SkinnedMesh | null = null;

  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      const b = obj as THREE.Bone;
      bones[b.name] = b;
      boneList.push(b);
    }
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const sm = obj as THREE.SkinnedMesh;
      const matName = Array.isArray(sm.material) ? '' : sm.material?.name || '';
      if (sm.name.includes('001') || matName.startsWith('M_Shorts')) {
        sm.visible = false;
      } else {
        mainSkinned = sm;
        sm.castShadow = true;
        sm.receiveShadow = true;
        sm.frustumCulled = false;
      }
    }
  });

  const skinMat = createPBRSkinMaterial(profile, minY, height);
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh && obj.visible) {
      (obj as THREE.SkinnedMesh).material = skinMat;
    }
  });

  if (mainSkinned) {
    const sm = mainSkinned as THREE.SkinnedMesh;
    const boneIdxMap: Record<string, number> = {};
    sm.skeleton.bones.forEach((b, i) => {
      boneIdxMap[b.name] = i;
    });
    const parent = sm.parent || root;
    parent.add(buildSkinnedJersey(profile, sm.skeleton, sm.bindMatrix, boneIdxMap));
    parent.add(buildSkinnedBaggyShorts(profile, sm.skeleton, sm.bindMatrix, boneIdxMap));
  }

  // Attach sculpted retro high-top sneakers aligned cleanly to foot_l / foot_r
  root.updateMatrixWorld(true);
  for (const s of ['l', 'r'] as const) {
    const foot = bones[`foot_${s}`];
    const ball = bones[`ball_${s}`];
    if (foot && ball) {
      const shoe = buildHighTopSneaker(profile, s === 'l' ? 1 : -1);
      const fW = new THREE.Vector3();
      const bW = new THREE.Vector3();
      foot.getWorldPosition(fW);
      ball.getWorldPosition(bW);
      const fwdW = bW.clone().sub(fW);
      fwdW.y = 0;
      fwdW.normalize();
      const upW = new THREE.Vector3(0, 1, 0);
      const rightW = new THREE.Vector3().crossVectors(upW, fwdW).normalize();
      const shoeWorldMat = new THREE.Matrix4().makeBasis(rightW, upW, fwdW);
      const footWorldQ = new THREE.Quaternion();
      foot.getWorldQuaternion(footWorldQ);
      const localQ = footWorldQ.clone().invert().multiply(new THREE.Quaternion().setFromRotationMatrix(shoeWorldMat));
      shoe.quaternion.copy(localQ);
      const soleOffsetW = new THREE.Vector3(0, -fW.y, 0).applyQuaternion(footWorldQ.clone().invert());
      shoe.position.copy(soleOffsetW);
      foot.add(shoe);
    }
  }

  attachLimbGear(profile, bones);

  // Expressive NBA Jam head sprite seated snugly onto 3D neck
  const headTexNormal = createHeadTexture(headImg, profile.headCol, false);
  const headTexRoar = createHeadTexture(headImg, profile.headCol, true);
  const headMat = new THREE.SpriteMaterial({
    map: headTexNormal,
    transparent: true,
    alphaTest: 0.06,
    depthTest: true,
    color: new THREE.Color(0xfff8f0),
  });
  const headSprite = new THREE.Sprite(headMat);
  headSprite.scale.set(0.45, 0.45, 1);
  headSprite.center.set(0.5, 0.25);

  // Floor indicators (user control gold ring / pass target cyan ring + ON FIRE! ring)
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf5b52e,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 32), ringMat);
  ringMesh.rotation.x = -Math.PI * 0.5;
  ringMesh.position.y = 0.025;
  ringMesh.visible = false;
  scene.add(ringMesh);

  const fireRingMat = new THREE.MeshBasicMaterial({
    color: 0xff5a12,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const fireRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.72, 32), fireRingMat);
  fireRingMesh.rotation.x = -Math.PI * 0.5;
  fireRingMesh.position.y = 0.032;
  fireRingMesh.visible = false;
  scene.add(fireRingMesh);

  // Invisible Mixamo locomotion driver
  const driverRoot = SkeletonUtils.clone(mixamoGltf.scene);
  driverRoot.visible = false;
  driverScene.add(driverRoot);
  const driverBones: Record<string, THREE.Bone> = {};
  driverRoot.traverse((o) => {
    if ((o as THREE.Bone).isBone) driverBones[o.name] = o as THREE.Bone;
  });
  const clipIdle = mixamoGltf.animations.find((a) => a.name === 'idle') || mixamoGltf.animations[0];
  const clipWalk = mixamoGltf.animations.find((a) => a.name === 'walk') || clipIdle;
  const clipRun = mixamoGltf.animations.find((a) => a.name === 'run') || clipWalk;
  const mixer = new THREE.AnimationMixer(driverRoot);
  const actIdle = mixer.clipAction(clipIdle);
  const actWalk = mixer.clipAction(clipWalk);
  const actRun = mixer.clipAction(clipRun);
  actIdle.play();
  actWalk.play();
  actRun.play();
  actIdle.setEffectiveWeight(1);
  actWalk.setEffectiveWeight(0);
  actRun.setEffectiveWeight(0);
  mixer.update(idx * 0.27);

  const container = new THREE.Group();
  container.add(root);
  container.add(headSprite);
  scene.add(container);

  return {
    profile,
    container,
    root,
    bones,
    boneList,
    restQuats: boneList.map((b) => b.quaternion.clone()),
    prevQuats: boneList.map((b) => b.quaternion.clone()),
    initializedQuats: false,
    headSprite,
    headMat,
    headTexNormal,
    headTexRoar,
    ringMesh,
    ringMat,
    fireRingMesh,
    fireRingMat,
    driverRoot,
    driverBones,
    mixer,
    actIdle,
    actWalk,
    actRun,
    facingYaw: profile.team === 0 ? Math.PI * 0.44 : -Math.PI * 0.44,
    speedSmooth: 0,
    setExpression(roar: boolean, bigHead: boolean, facingRight: boolean) {
      const tex = roar ? headTexRoar : headTexNormal;
      if (headMat.map !== tex) {
        headMat.map = tex;
        headMat.needsUpdate = true;
      }
      tex.repeat.x = facingRight ? 1 : -1;
      tex.offset.x = facingRight ? 0 : 1;
      const sz = bigHead ? 0.72 : 0.45;
      headSprite.scale.set(sz, sz, 1);
    },
    syncHeadAndRings(
      floorX: number,
      floorZ: number,
      isUser: boolean,
      isPassTarget: boolean,
      isOnFire: boolean,
      isGB: boolean,
      time: number,
    ) {
      const neck = bones['neck_01'];
      const head = bones['head'];
      if (neck && head) {
        neck.getWorldPosition(_pN);
        head.getWorldPosition(_pH);
        _pN.lerp(_pH, 0.4);
        container.worldToLocal(_pN);
        headSprite.position.copy(_pN);
      }

      if (isUser || isPassTarget) {
        ringMesh.visible = true;
        ringMesh.position.set(floorX, 0.024, floorZ);
        ringMat.color.setHex(isUser ? 0xf5b52e : 0x38bdf8);
        const pulse = 1 + Math.sin(time * 7.5) * 0.06;
        ringMesh.scale.set(pulse, pulse, 1);
      } else {
        ringMesh.visible = false;
      }

      if (isOnFire || isGB) {
        fireRingMesh.visible = true;
        fireRingMesh.position.set(floorX, 0.032, floorZ);
        fireRingMat.color.setHex(isGB ? 0x38bdf8 : 0xff5a12);
        const pulse = 1 + Math.sin(time * 12) * 0.14;
        fireRingMesh.scale.set(pulse, pulse, 1);
      } else {
        fireRingMesh.visible = false;
      }
    },
  };
}
