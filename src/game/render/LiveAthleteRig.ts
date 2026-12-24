import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { PlayerState } from '../types';

export interface LiveRenderResult {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  footY: number;
  hand: [number, number];
  head: [number, number];
  headTilt: number;
  headFacing: 1 | -1;
}

interface AthleteVisualProfile {
  team: 0 | 1;
  num: string;
  word: string;
  skin: string;
  jersey: string;
  trim: string;
  shorts: string;
  shoe: string;
  shoeAcc: string;
  sleeve: number;
  wrist: number;
  knee: number;
  sxz: number;
  sy: number;
}

// Exact skin tones sampled directly from jam_heads.webp so head & body match seamlessly!
const VISUAL_PROFILES: Record<string, AthleteVisualProfile> = {
  stretch: {
    team: 0,
    num: '7',
    word: 'RUCKER',
    skin: '#965c42',
    jersey: '#1b1f2b',
    trim: '#f5b52e',
    shorts: '#f0ac22',
    shoe: '#181b24',
    shoeAcc: '#f5b52e',
    sleeve: 0,
    wrist: 1,
    knee: 1,
    sxz: 1.02,
    sy: 1.06,
  },
  silk: {
    team: 0,
    num: '1',
    word: 'RUCKER',
    skin: '#9a5d3e',
    jersey: '#1b1f2b',
    trim: '#f5b52e',
    shorts: '#f0ac22',
    shoe: '#f4f0e8',
    shoeAcc: '#f5b52e',
    sleeve: 1,
    wrist: 0,
    knee: 0,
    sxz: 0.99,
    sy: 1.0,
  },
  brickhouse: {
    team: 0,
    num: '34',
    word: 'RUCKER',
    skin: '#96593e',
    jersey: '#1b1f2b',
    trim: '#f5b52e',
    shorts: '#f0ac22',
    shoe: '#181b24',
    shoeAcc: '#f5b52e',
    sleeve: 0,
    wrist: 1,
    knee: 1,
    sxz: 1.13,
    sy: 1.04,
  },
  treysmooth: {
    team: 1,
    num: '11',
    word: 'BLACKTOP',
    skin: '#bd7a50',
    jersey: '#f6f2ea',
    trim: '#dc2635',
    shorts: '#d82433',
    shoe: '#f6f2ea',
    shoeAcc: '#dc2635',
    sleeve: 0,
    wrist: 1,
    knee: 1,
    sxz: 1.02,
    sy: 1.05,
  },
  bonafide: {
    team: 1,
    num: '3',
    word: 'BLACKTOP',
    skin: '#c27a4f',
    jersey: '#f6f2ea',
    trim: '#dc2635',
    shorts: '#d82433',
    shoe: '#1a1d26',
    shoeAcc: '#dc2635',
    sleeve: 1,
    wrist: 0,
    knee: 0,
    sxz: 0.99,
    sy: 1.0,
  },
  djtitan: {
    team: 1,
    num: '34',
    word: 'BLACKTOP',
    skin: '#94583f',
    jersey: '#f6f2ea',
    trim: '#dc2635',
    shorts: '#d82433',
    shoe: '#1a1d26',
    shoeAcc: '#dc2635',
    sleeve: 0,
    wrist: 1,
    knee: 1,
    sxz: 1.14,
    sy: 1.04,
  },
};

const RIG_W = 336;
const RIG_H = 392;
// Overhead arena floodlight centered slightly front-top so BOTH left-facing and right-facing athletes stay bright & vibrant!
const LIGHT_DIR = new THREE.Vector3(0.08, 0.68, 0.73).normalize();
const RIM_DIR = new THREE.Vector3(-0.35, 0.55, -0.76).normalize();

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

function hexToVec3(hex: string): THREE.Vector3 {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
}

function makeJerseyCanvasTex(
  jerseyHex: string,
  trimHex: string,
  wordStr: string,
  numStr: string,
  numFgHex: string,
  wordHex: string,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = jerseyHex;
  g.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 2) {
    const f = Math.sin((x / 512) * Math.PI * 16) * 0.04;
    g.fillStyle = f > 0 ? `rgba(255,255,255,${f})` : `rgba(12,10,20,${-f * 1.4})`;
    g.fillRect(x, 0, 2, 512);
  }
  g.fillStyle = 'rgba(0,0,0,0.05)';
  for (let y = 0; y < 512; y += 6) {
    for (let x = y % 12 === 0 ? 0 : 3; x < 512; x += 6) g.fillRect(x, y, 2, 2);
  }

  for (const cx of [0, 256, 512]) {
    g.fillStyle = '#0d0e14';
    g.fillRect(cx - 29, 0, 58, 512);
    g.fillStyle = '#f8f6f0';
    g.fillRect(cx - 26, 0, 52, 512);
    g.fillStyle = '#0d0e14';
    g.fillRect(cx - 21, 0, 42, 512);
    g.fillStyle = trimHex;
    g.fillRect(cx - 18, 0, 36, 512);
  }

  g.fillStyle = trimHex;
  g.fillRect(0, 0, 512, 24);
  g.fillStyle = '#0d0e14';
  g.fillRect(0, 24, 512, 7);
  g.fillStyle = '#0d0e14';
  g.fillRect(0, 486, 512, 6);
  g.fillStyle = trimHex;
  g.fillRect(0, 492, 512, 20);

  const drawFrontOrBack = (cx: number, isFront: boolean) => {
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    if (isFront) {
      g.font = '900 36px Impact, "Arial Black", sans-serif';
      g.strokeStyle = '#0d0e14';
      g.lineWidth = 9;
      g.strokeText(wordStr, cx, 134);
      g.fillStyle = wordHex;
      g.fillText(wordStr, cx, 134);
    }
    g.font = '900 132px Impact, "Arial Black", sans-serif';
    g.strokeStyle = '#0d0e14';
    g.lineWidth = 19;
    g.strokeText(numStr, cx, isFront ? 259 : 220);
    g.strokeStyle = wordHex;
    g.lineWidth = 7;
    g.strokeText(numStr, cx, isFront ? 259 : 220);
    g.fillStyle = numFgHex;
    g.fillText(numStr, cx, isFront ? 259 : 220);
    g.restore();
  };
  drawFrontOrBack(384, true);
  drawFrontOrBack(128, false);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function makeShortsCanvasTex(shortsHex: string, panelHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = shortsHex;
  g.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 2) {
    const fold = Math.sin((x / 512) * Math.PI * 12);
    if (fold < -0.55) {
      g.fillStyle = 'rgba(12, 10, 22, 0.14)';
      g.fillRect(x, 0, 2, 512);
    } else if (fold > 0.65) {
      g.fillStyle = 'rgba(255, 250, 240, 0.08)';
      g.fillRect(x, 0, 2, 512);
    }
  }
  g.fillStyle = panelHex;
  g.fillRect(0, 0, 512, 44);
  g.fillStyle = '#0d0e14';
  g.fillRect(0, 44, 512, 7);

  for (const cx of [0, 256, 512]) {
    g.fillStyle = '#0d0e14';
    g.fillRect(cx - 36, 50, 72, 462);
    g.fillStyle = '#f8f6f0';
    g.fillRect(cx - 32, 50, 64, 462);
    g.fillStyle = '#0d0e14';
    g.fillRect(cx - 26, 50, 52, 462);
    g.fillStyle = panelHex;
    g.fillRect(cx - 22, 50, 44, 462);
  }
  g.fillStyle = '#0d0e14';
  g.fillRect(0, 458, 512, 7);
  g.fillStyle = '#f8f6f0';
  g.fillRect(0, 465, 512, 11);
  g.fillStyle = '#0d0e14';
  g.fillRect(0, 476, 512, 6);
  g.fillStyle = panelHex;
  g.fillRect(0, 482, 512, 30);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function createGraphicNovelMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    map,
    side: THREE.DoubleSide,
  });
  const sharedU = {
    uLightDir: { value: LIGHT_DIR },
    uRimDir: { value: RIM_DIR },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedU);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldNormal;\nvarying vec3 vViewDir;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec3 nObj = normal;
        #ifdef USE_SKINNING
          mat4 skinM = mat4(0.0);
          skinM += skinWeight.x * boneMatX;
          skinM += skinWeight.y * boneMatY;
          skinM += skinWeight.z * boneMatZ;
          skinM += skinWeight.w * boneMatW;
          nObj = (skinM * vec4(nObj, 0.0)).xyz;
        #endif
        vWorldNormal = normalize(mat3(modelMatrix) * nObj);
        vec4 wpCalc = modelMatrix * vec4(transformed, 1.0);
        vViewDir = normalize(cameraPosition - wpCalc.xyz);
      `,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWorldNormal;
varying vec3 vViewDir;
uniform vec3 uLightDir;
uniform vec3 uRimDir;
`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        vec3 N = normalize(vWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 V = normalize(vViewDir);
        float ndl = dot(N, uLightDir);
        float band1 = smoothstep(-0.48, -0.18, ndl);
        float band2 = smoothstep(0.24, 0.42, ndl);
        vec3 shadowTint = vec3(0.72, 0.66, 0.68);
        vec3 midTint    = vec3(0.96, 0.94, 0.92);
        vec3 litTint    = vec3(1.12, 1.09, 1.04);
        vec3 shade = mix(shadowTint, midTint, band1);
        shade = mix(shade, litTint, band2);

        vec3 H = normalize(uLightDir + V);
        float spec = smoothstep(0.86, 0.93, max(0.0, dot(N, H))) * 0.06;
        float rim = smoothstep(0.58, 0.76, 1.0 - max(0.0, dot(N, V))) * smoothstep(-0.1, 0.4, dot(N, uRimDir)) * 0.22;
        outgoingLight = outgoingLight * shade + vec3(1.0, 0.88, 0.68) * (spec + rim);

        // Crisp Spider-Verse graphic ink contour along silhouette curves!
        float fresInk = smoothstep(0.34, 0.16, max(0.0, dot(N, V)));
        outgoingLight = mix(outgoingLight, vec3(0.008, 0.008, 0.014), fresInk * 0.85);
        #include <opaque_fragment>
      `,
      );
  };
  return mat;
}

function createOutlineMaterial(extrude = 0.008, limbsOnly = false): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x0e0d14,
    side: THREE.BackSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBP;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBP = position;
        float axV = abs(position.x);
        if (position.y > 1.545) {
          transformed = vec3(0.0, 1.52, 0.0);
        } else {
          ${
            limbsOnly
              ? `
          float armMask = smoothstep(0.18, 0.25, axV) * (1.0 - smoothstep(0.62, 0.72, axV)) * smoothstep(1.26, 1.36, position.y);
          float calfMask = smoothstep(0.22, 0.34, position.y) * (1.0 - smoothstep(0.45, 0.54, position.y));
          float shoeMask = 1.0 - smoothstep(0.10, 0.14, position.y);
          transformed += normalize(objectNormal) * (armMask * 0.017 + calfMask * 0.008 + shoeMask * 0.015 + ${extrude.toFixed(4)});
          `
              : `transformed += normalize(objectNormal) * ${extrude.toFixed(4)};`
          }
        }
      `,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBP;')
      .replace(
        '#include <opaque_fragment>',
        `if (vBP.y > 1.540) discard;
        ${limbsOnly ? 'if (vBP.y > 0.54 && vBP.y < 1.44 && abs(vBP.x) < 0.185) discard;' : ''}
        #include <opaque_fragment>`,
      );
  };
  return mat;
}

function createBodyGraphicNovelMaterial(p: AthleteVisualProfile): THREE.MeshBasicMaterial {
  const uniforms = {
    uSkin: { value: hexToVec3(p.skin) },
    uJersey: { value: hexToVec3(p.jersey) },
    uTrim: { value: hexToVec3(p.trim) },
    uShoe: { value: hexToVec3(p.shoe) },
    uShoeAcc: { value: hexToVec3(p.shoeAcc) },
    uSleeve: { value: p.sleeve },
    uWrist: { value: p.wrist },
    uKnee: { value: p.knee },
    uLightDir: { value: LIGHT_DIR },
    uRimDir: { value: RIM_DIR },
  };
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vBindPos;\nvarying vec3 vWorldNormal;\nvarying vec3 vViewDir;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBindPos = position;
        float axV = abs(position.x);
        if (position.y > 1.545) {
          transformed = vec3(0.0, 1.52, 0.0);
        } else {
          float insideUniform = smoothstep(0.55, 0.62, position.y) * (1.0 - smoothstep(1.36, 1.44, position.y)) * (1.0 - smoothstep(0.16, 0.21, axV));
          transformed.x *= 1.0 - insideUniform * 0.30;
          transformed.z *= 1.0 - insideUniform * 0.28;
          float armMask = smoothstep(0.18, 0.25, axV) * (1.0 - smoothstep(0.62, 0.72, axV)) * smoothstep(1.26, 1.36, position.y);
          float calfMask = smoothstep(0.22, 0.34, position.y) * (1.0 - smoothstep(0.45, 0.54, position.y));
          float shoeMask = 1.0 - smoothstep(0.10, 0.14, position.y);
          transformed += normalize(objectNormal) * (armMask * 0.017 + calfMask * 0.008 + shoeMask * 0.015);
        }
      `,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec3 nObj = normal;
        #ifdef USE_SKINNING
          mat4 skinM = mat4(0.0);
          skinM += skinWeight.x * boneMatX;
          skinM += skinWeight.y * boneMatY;
          skinM += skinWeight.z * boneMatZ;
          skinM += skinWeight.w * boneMatW;
          nObj = (skinM * vec4(nObj, 0.0)).xyz;
        #endif
        vWorldNormal = normalize(mat3(modelMatrix) * nObj);
        vec4 wpCalc = modelMatrix * vec4(transformed, 1.0);
        vViewDir = normalize(cameraPosition - wpCalc.xyz);
      `,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBindPos;
varying vec3 vWorldNormal;
varying vec3 vViewDir;
uniform vec3 uSkin; uniform vec3 uJersey; uniform vec3 uTrim;
uniform vec3 uShoe; uniform vec3 uShoeAcc;
uniform float uSleeve; uniform float uWrist; uniform float uKnee;
uniform vec3 uLightDir; uniform vec3 uRimDir;
`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        if (vBindPos.y > 1.540) discard;
        vec3 bp = vBindPos;
        float ax = abs(bp.x);
        vec3 baseCol = uSkin;
        float isSkin = 1.0;

        if (bp.y < 0.135) {
          isSkin = 0.0;
          baseCol = uShoe;
          if (bp.y < 0.034) baseCol = vec3(0.88, 0.84, 0.77);
          else if (bp.y < 0.044) baseCol = uShoeAcc;
          else if (bp.y > 0.100 && bp.y < 0.126) baseCol = uShoeAcc;
          else if (bp.z > 0.02 && bp.y > 0.045 && bp.y < 0.098) {
            float lace = step(0.45, fract(bp.y * 55.0));
            baseCol = mix(uShoe, vec3(0.90, 0.88, 0.84), lace * 0.82);
          }
        } else if (bp.y < 0.265) {
          isSkin = 0.0;
          baseCol = vec3(0.88, 0.86, 0.81);
          if ((bp.y > 0.222 && bp.y < 0.238) || (bp.y > 0.194 && bp.y < 0.207)) baseCol = uTrim;
        } else if (bp.y < 0.55) {
          if (uKnee > 0.5 && bp.x > 0.01 && bp.y > 0.39 && bp.y < 0.54) {
            isSkin = 0.0;
            baseCol = mix(uJersey, vec3(0.025, 0.03, 0.05), 0.55);
            if (bp.y < 0.408) baseCol = uTrim;
          }
        } else {
          if (uSleeve > 0.5 && bp.x < -0.23 && bp.x > -0.68) {
            isSkin = 0.0;
            baseCol = vec3(0.025, 0.03, 0.05);
            if (bp.x > -0.26 || bp.x < -0.65) baseCol = uTrim;
          }
          if (uWrist > 0.5 && ax > 0.59 && ax < 0.68) {
            isSkin = 0.0;
            baseCol = uTrim;
          }
        }

        vec3 N = normalize(vWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 V = normalize(vViewDir);
        float ndl = dot(N, uLightDir);
        float band1 = smoothstep(-0.18, -0.04, ndl);
        float band2 = smoothstep(0.30, 0.44, ndl);
        vec3 shadowTint = mix(vec3(0.42, 0.34, 0.36), vec3(0.46, 0.32, 0.26), isSkin);
        vec3 midTint    = vec3(0.90, 0.87, 0.84);
        vec3 litTint    = vec3(1.16, 1.08, 0.98);
        vec3 shade = mix(shadowTint, midTint, band1);
        shade = mix(shade, litTint, band2);

        vec3 H = normalize(uLightDir + V);
        float spec = smoothstep(0.84, 0.92, max(0.0, dot(N, H))) * (isSkin > 0.5 ? 0.16 : 0.06);
        float rim = smoothstep(0.58, 0.76, 1.0 - max(0.0, dot(N, V))) * smoothstep(-0.1, 0.4, dot(N, uRimDir)) * 0.22;
        outgoingLight = baseCol * shade + vec3(1.0, 0.86, 0.66) * (spec + rim);

        float fresInk = smoothstep(0.36, 0.17, max(0.0, dot(N, V)));
        outgoingLight = mix(outgoingLight, vec3(0.008, 0.008, 0.014), fresInk * 0.88);
        #include <opaque_fragment>
      `,
      );
  };
  return mat;
}

function buildSkinnedJerseyGeometry(boneIdx: Record<string, number>): THREE.BufferGeometry {
  const yBot = 0.915;
  const yTop = 1.498;
  const segR = 30;
  const segH = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const sIdx: number[] = [];
  const sWgt: number[] = [];

  const iHips = boneIdx['mixamorigHips'] ?? 0;
  const iSp0 = boneIdx['mixamorigSpine'] ?? 0;
  const iSp1 = boneIdx['mixamorigSpine1'] ?? 0;
  const iSp2 = boneIdx['mixamorigSpine2'] ?? 0;

  for (let iy = 0; iy <= segH; iy++) {
    const v = iy / segH;
    const y = yBot + (yTop - yBot) * v;
    const rx = 0.176 + 0.034 * Math.pow(v, 1.35) + Math.sin(v * Math.PI) * 0.006;
    const rz = 0.137 + 0.018 * Math.sin(v * Math.PI * 0.85);
    const zOff = 0.008;

    let b0 = iHips;
    let b1 = iSp0;
    let w0 = 1;
    let w1 = 0;
    if (y < 1.07) {
      const t = clamp01((y - 0.915) / 0.155);
      b0 = iHips;
      b1 = iSp0;
      w0 = 1 - t;
      w1 = t;
    } else if (y < 1.24) {
      const t = (y - 1.07) / 0.17;
      b0 = iSp0;
      b1 = iSp1;
      w0 = 1 - t;
      w1 = t;
    } else {
      const t = clamp01((y - 1.24) / 0.22);
      b0 = iSp1;
      b1 = iSp2;
      w0 = 1 - t;
      w1 = t;
    }

    for (let ir = 0; ir <= segR; ir++) {
      const u = ir / segR;
      const theta = u * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      const pleat = (1 - v) * Math.sin(theta * 6.0) * 0.004;
      let yMod = y;
      if (v > 0.74) {
        const topF = (v - 0.74) / 0.26;
        const frontV = Math.max(0, st - 0.56) / 0.44;
        yMod -= frontV * frontV * 0.075 * topF;
        const armScoop = Math.max(0, Math.abs(ct) - 0.72) / 0.28;
        yMod -= armScoop * armScoop * 0.088 * topF;
      }
      const topPinch = v > 0.92 ? 1 - ((v - 0.92) / 0.08) * 0.06 : 1.0;
      positions.push(ct * (rx * topPinch + pleat), yMod, zOff + st * (rz * topPinch + pleat));
      uvs.push(1 - u, v);
      sIdx.push(b0, b1, 0, 0);
      sWgt.push(w0, w1, 0, 0);
    }
  }
  for (let iy = 0; iy < segH; iy++) {
    for (let ir = 0; ir < segR; ir++) {
      const a = iy * (segR + 1) + ir;
      const b = a + 1;
      const c = a + (segR + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSkinnedShortsGeometry(boneIdx: Record<string, number>): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const sIdx: number[] = [];
  const sWgt: number[] = [];

  const iHips = boneIdx['mixamorigHips'] ?? 0;
  const iLUp = boneIdx['mixamorigLeftUpLeg'] ?? 0;
  const iRUp = boneIdx['mixamorigRightUpLeg'] ?? 0;
  const iLLeg = boneIdx['mixamorigLeftLeg'] ?? 0;
  const iRLeg = boneIdx['mixamorigRightLeg'] ?? 0;

  let vOffset = 0;
  {
    const segR = 24;
    const segH = 6;
    const yBot = 0.82;
    const yTop = 1.01;
    for (let iy = 0; iy <= segH; iy++) {
      const v = iy / segH;
      const y = yBot + (yTop - yBot) * v;
      const rx = 0.175 - v * 0.008;
      const rz = 0.135 - v * 0.006;
      for (let ir = 0; ir <= segR; ir++) {
        const u = ir / segR;
        const theta = u * Math.PI * 2;
        const x = Math.cos(theta) * rx;
        positions.push(x, y, 0.004 + Math.sin(theta) * rz);
        uvs.push(u, 0.68 + v * 0.32);
        const legShare = (1 - v) * 0.45;
        sIdx.push(iHips, x >= 0 ? iLUp : iRUp, 0, 0);
        sWgt.push(1 - legShare, legShare, 0, 0);
      }
    }
    for (let iy = 0; iy < segH; iy++) {
      for (let ir = 0; ir < segR; ir++) {
        const a = vOffset + iy * (segR + 1) + ir;
        const b = a + 1;
        const c = a + (segR + 1);
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    vOffset += (segH + 1) * (segR + 1);
  }

  for (const side of [1, -1]) {
    const segR = 24;
    const segH = 10;
    const yBot = 0.525;
    const yTop = 0.92;
    const legCx = side * 0.095;
    const upBone = side > 0 ? iLUp : iRUp;
    const lowBone = side > 0 ? iLLeg : iRLeg;

    for (let iy = 0; iy <= segH; iy++) {
      const v = iy / segH;
      const y = yBot + (yTop - yBot) * v;
      const rx = 0.106 - v * 0.008;
      const rz = 0.116 - v * 0.006;
      const cx = legCx * (1.0 - v * 0.1);
      for (let ir = 0; ir <= segR; ir++) {
        const u = ir / segR;
        const theta = u * Math.PI * 2;
        const pleat = (1 - v) * Math.sin(theta * 5.0) * 0.005;
        positions.push(cx + Math.cos(theta) * (rx + pleat), y, 0.005 + Math.sin(theta) * (rz + pleat));
        uvs.push(side > 0 ? u : (u + 0.5) % 1.0, v * 0.76);
        if (v > 0.65) {
          const t = (v - 0.65) / 0.35;
          sIdx.push(upBone, iHips, 0, 0);
          sWgt.push(1 - t * 0.72, t * 0.72, 0, 0);
        } else if (v < 0.18) {
          const t = (0.18 - v) / 0.18;
          sIdx.push(upBone, lowBone, 0, 0);
          sWgt.push(1 - t * 0.16, t * 0.16, 0, 0);
        } else {
          sIdx.push(upBone, 0, 0, 0);
          sWgt.push(1, 0, 0, 0);
        }
      }
    }
    for (let iy = 0; iy < segH; iy++) {
      for (let ir = 0; ir < segR; ir++) {
        const a = vOffset + iy * (segR + 1) + ir;
        const b = a + 1;
        const c = a + (segR + 1);
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    vOffset += (segH + 1) * (segR + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWgt, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface PlayerRigInstance {
  root: THREE.Object3D;
  profile: AthleteVisualProfile;
  bones: Record<string, THREE.Bone>;
  boneList: THREE.Bone[];
  prevQuats: THREE.Quaternion[];
  initializedQuats: boolean;
  mixer: THREE.AnimationMixer;
  actIdle: THREE.AnimationAction;
  actWalk: THREE.AnimationAction;
  actRun: THREE.AnimationAction;
  facingYaw: number;
  speedSmooth: number;
  dribblePhase: number;
  lastUpdateTime: number;
  lastResult: LiveRenderResult | null;
}

export class LiveAthleteRig {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private groundFootY = 0.8847;
  private ready = false;
  private instances = new Map<string, PlayerRigInstance>();

  // Scratch math objects (zero per-frame GC!)
  private _p0 = new THREE.Vector3();
  private _p1 = new THREE.Vector3();
  private _curDir = new THREE.Vector3();
  private _desDir = new THREE.Vector3();
  private _deltaQ = new THREE.Quaternion();
  private _parentQ = new THREE.Quaternion();
  private _curWorldQ = new THREE.Quaternion();
  private _rootQ = new THREE.Quaternion();
  private _targetLocalQ = new THREE.Quaternion();
  private _lf = new THREE.Vector3();
  private _rf = new THREE.Vector3();
  private _lt = new THREE.Vector3();
  private _rt = new THREE.Vector3();
  private _handPos = new THREE.Vector3();
  private _headPos = new THREE.Vector3();
  private _neckPos = new THREE.Vector3();

  constructor() {
    this.camera = new THREE.PerspectiveCamera(30, RIG_W / RIG_H, 0.1, 40);
    this.camera.position.set(0.18, 1.56, 5.3);
    this.camera.lookAt(0, 1.12, 0);
    this.camera.updateMatrixWorld(true);
    this.camera.updateProjectionMatrix();

    const gp = new THREE.Vector3(0, 0, 0).project(this.camera);
    this.groundFootY = (1 - gp.y) * 0.5;

    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    try {
      const r = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      r.setClearColor(0x000000, 0);
      r.setSize(RIG_W, RIG_H, false);
      r.setPixelRatio(1);
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.NoToneMapping;
      this.renderer = r;
    } catch {
      // Headless / WebGL-disabled environment: cleanly fall back to 2D HD sprite sheets
      this.renderer = null;
      return;
    }

    this.loadModel();
  }

  isReady(): boolean {
    return this.ready && this.renderer !== null;
  }

  private async loadModel(): Promise<void> {
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync('./assets/models/Xbot.glb');

      const clipIdle = gltf.animations.find((a) => a.name === 'idle') ?? gltf.animations[0];
      const clipWalk = gltf.animations.find((a) => a.name === 'walk') ?? clipIdle;
      const clipRun = gltf.animations.find((a) => a.name === 'run') ?? clipWalk;

      // Inspect skeleton bone index map once and share jersey/shorts BufferGeometry across all 6 players!
      let templateSkinned: THREE.SkinnedMesh | null = null;
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.SkinnedMesh).isSkinnedMesh && !templateSkinned) {
          templateSkinned = obj as THREE.SkinnedMesh;
        }
      });
      if (!templateSkinned) return;

      const boneIdx: Record<string, number> = {};
      (templateSkinned as THREE.SkinnedMesh).skeleton.bones.forEach((b, idx) => {
        boneIdx[b.name] = idx;
      });
      const sharedJerseyGeo = buildSkinnedJerseyGeometry(boneIdx);
      const sharedShortsGeo = buildSkinnedShortsGeometry(boneIdx);
      const sharedOutlineMat = createOutlineMaterial(0.0082, false);
      const sharedLimbOutlineMat = createOutlineMaterial(0.0075, true);

      for (const [id, profile] of Object.entries(VISUAL_PROFILES)) {
        const cloned = SkeletonUtils.clone(gltf.scene);
        cloned.visible = false;
        this.scene.add(cloned);

        const bones: Record<string, THREE.Bone> = {};
        const boneList: THREE.Bone[] = [];
        const skinnedMeshes: THREE.SkinnedMesh[] = [];
        cloned.traverse((obj) => {
          if ((obj as THREE.Bone).isBone) {
            const b = obj as THREE.Bone;
            bones[b.name] = b;
            boneList.push(b);
          }
          if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
            skinnedMeshes.push(obj as THREE.SkinnedMesh);
          }
        });

        const baseMesh = skinnedMeshes[0];
        if (!baseMesh || !baseMesh.parent) continue;
        const skeleton = baseMesh.skeleton;

        const bodyMat = createBodyGraphicNovelMaterial(profile);
        for (const sm of skinnedMeshes) {
          sm.material = bodyMat;
          sm.frustumCulled = false;
          if (sm.name === 'Beta_Surface' && sm.parent) {
            const limbOutline = new THREE.SkinnedMesh(sm.geometry, sharedLimbOutlineMat);
            limbOutline.bind(skeleton, sm.bindMatrix);
            limbOutline.frustumCulled = false;
            sm.parent.add(limbOutline);
          }
        }

        const jerseyTex = makeJerseyCanvasTex(
          profile.jersey,
          profile.trim,
          profile.word,
          profile.num,
          profile.team === 0 ? '#f5b52e' : '#dc2635',
          profile.team === 0 ? '#fff6dc' : '#1a1d28',
        );
        const shortsTex = makeShortsCanvasTex(profile.shorts, profile.jersey);
        const jerseyMat = createGraphicNovelMaterial(jerseyTex);
        const shortsMat = createGraphicNovelMaterial(shortsTex);

        const jerseyMesh = new THREE.SkinnedMesh(sharedJerseyGeo, jerseyMat);
        jerseyMesh.bind(skeleton, baseMesh.bindMatrix);
        jerseyMesh.frustumCulled = false;
        baseMesh.parent.add(jerseyMesh);

        const shortsMesh = new THREE.SkinnedMesh(sharedShortsGeo, shortsMat);
        shortsMesh.bind(skeleton, baseMesh.bindMatrix);
        shortsMesh.frustumCulled = false;
        baseMesh.parent.add(shortsMesh);

        // Crisp 60 FPS graphic-novel BackSide ink outlines on uniform (zero internal joint artifacts!)
        const jerseyOutline = new THREE.SkinnedMesh(sharedJerseyGeo, sharedOutlineMat);
        jerseyOutline.bind(skeleton, baseMesh.bindMatrix);
        jerseyOutline.frustumCulled = false;
        baseMesh.parent.add(jerseyOutline);

        const shortsOutline = new THREE.SkinnedMesh(sharedShortsGeo, sharedOutlineMat);
        shortsOutline.bind(skeleton, baseMesh.bindMatrix);
        shortsOutline.frustumCulled = false;
        baseMesh.parent.add(shortsOutline);

        const mixer = new THREE.AnimationMixer(cloned);
        const actIdle = mixer.clipAction(clipIdle);
        const actWalk = mixer.clipAction(clipWalk);
        const actRun = mixer.clipAction(clipRun);
        actIdle.play();
        actWalk.play();
        actRun.play();
        actIdle.setEffectiveWeight(1);
        actWalk.setEffectiveWeight(0);
        actRun.setEffectiveWeight(0);

        // Offset initial cycle slightly per player so teammates don't walk in robotic sync!
        const phaseOffset = Object.keys(VISUAL_PROFILES).indexOf(id) * 0.27;
        mixer.update(phaseOffset);

        this.instances.set(id, {
          root: cloned,
          profile,
          bones,
          boneList,
          prevQuats: boneList.map((b) => b.quaternion.clone()),
          initializedQuats: false,
          mixer,
          actIdle,
          actWalk,
          actRun,
          facingYaw: profile.team === 0 ? 0.62 : -0.62,
          speedSmooth: 0,
          dribblePhase: phaseOffset * 4,
          lastUpdateTime: -1,
          lastResult: null,
        });
      }

      this.ready = this.instances.size > 0;
    } catch {
      this.ready = false;
    }
  }

  private aimBone(
    inst: PlayerRigInstance,
    boneName: string,
    childName: string,
    charX: number,
    charY: number,
    charZ: number,
    blend: number,
  ): void {
    const bone = inst.bones[boneName];
    const child = inst.bones[childName];
    if (!bone || !child || !bone.parent) return;
    inst.root.updateMatrixWorld(true);
    bone.getWorldPosition(this._p0);
    child.getWorldPosition(this._p1);
    this._curDir.copy(this._p1).sub(this._p0);
    if (this._curDir.lengthSq() < 1e-6) return;
    this._curDir.normalize();

    inst.root.getWorldQuaternion(this._rootQ);
    this._desDir.set(charX, charY, charZ).normalize().applyQuaternion(this._rootQ);
    this._deltaQ.setFromUnitVectors(this._curDir, this._desDir);
    bone.parent.getWorldQuaternion(this._parentQ);
    bone.getWorldQuaternion(this._curWorldQ);
    this._targetLocalQ
      .copy(this._parentQ)
      .invert()
      .multiply(this._deltaQ.multiply(this._curWorldQ));
    bone.quaternion.slerp(this._targetLocalQ, blend);
    bone.updateMatrixWorld(true);
  }

  private addRot(inst: PlayerRigInstance, name: string, dx: number, dy: number, dz: number): void {
    const b = inst.bones[name];
    if (!b) return;
    b.rotation.x += dx;
    b.rotation.y += dy;
    b.rotation.z += dz;
  }

  private groundFeet(inst: PlayerRigInstance, liftY = 0): void {
    inst.root.updateMatrixWorld(true);
    const lf = inst.bones['mixamorigLeftFoot'];
    const rf = inst.bones['mixamorigRightFoot'];
    const lt = inst.bones['mixamorigLeftToeBase'];
    const rt = inst.bones['mixamorigRightToeBase'];
    if (!lf || !rf || !lt || !rt) return;
    lf.getWorldPosition(this._lf);
    rf.getWorldPosition(this._rf);
    lt.getWorldPosition(this._lt);
    rt.getWorldPosition(this._rt);
    const minY = Math.min(this._lf.y - 0.08, this._rf.y - 0.08, this._lt.y - 0.02, this._rt.y - 0.02);
    inst.root.position.y += liftY - minY;
    inst.root.updateMatrixWorld(true);
  }

  /**
   * Advances this player's live 60 FPS skeletal state (at most once per frame timestamp)
   * and returns cached hand/head anchors + renders the athlete onto the offscreen WebGL canvas.
   */
  renderPlayer(
    p: PlayerState,
    time: number,
    onDefense: boolean,
    renderPixels = true,
  ): LiveRenderResult | null {
    if (!this.ready || !this.renderer) return null;
    const inst = this.instances.get(p.profile.id);
    if (!inst) return null;

    // Only advance skeletal simulation once per frame timestamp (so hand query + drawPlayer share exact frame!)
    const needsStep = inst.lastUpdateTime !== time;
    if (needsStep) {
      const dt = inst.lastUpdateTime < 0 ? 0.016 : clamp(time - inst.lastUpdateTime, 0.001, 0.05);
      inst.lastUpdateTime = time;
      this.stepSkeleton(inst, p, time, dt, onDefense);
    }

    if (renderPixels) {
      inst.root.visible = true;
      this.renderer.render(this.scene, this.camera);
      inst.root.visible = false;
    }

    return inst.lastResult;
  }

  private stepSkeleton(
    inst: PlayerRigInstance,
    p: PlayerState,
    time: number,
    dt: number,
    onDefense: boolean,
  ): void {
    const rawSpeed = Math.hypot(p.vx, p.vz);
    inst.speedSmooth += (rawSpeed - inst.speedSmooth) * Math.min(1, dt * 11);
    const spd = inst.speedSmooth;

    // 1. Determine natural 3D facing yaw (smoothly turning in 3D so jersey numbers NEVER mirror backwards!)
    const isActionAir =
      p.action === 'dunk' ||
      p.action === 'oopCatch' ||
      p.action === 'shoot' ||
      p.action === 'gather' ||
      p.action === 'pumpFake' ||
      p.action === 'block';
    const isDefGuard = onDefense && !p.hasBall && p.y <= 0.05 && (p.action === 'run' || p.action === 'idle') && spd < 4.5;

    let targetYaw: number;
    if (p.action === 'dunk' || p.action === 'oopCatch') {
      const u = p.dunkScored ? Math.max(0.76, actionProgress(p)) : actionProgress(p);
      const soar = ss(0.14, 0.36, u) * (1 - ss(0.84, 1.0, u));
      const slam = ss(0.46, 0.66, u) * (1 - ss(0.88, 1.0, u));
      targetYaw = p.facing * (0.86 + soar * 0.28 + slam * 0.12);
    } else if (p.action === 'trick') {
      const u = actionProgress(p);
      targetYaw = p.facing * (0.64 + Math.sin(u * Math.PI * 2) * 0.26);
    } else if (p.action === 'stumble') {
      const u = clamp01(1 - p.stumbleTimer / 1.25);
      targetYaw = p.facing * (0.50 - Math.sin(u * Math.PI) * 0.34);
    } else if (isDefGuard) {
      targetYaw = p.facing * 0.54;
    } else if (spd > 0.45 && !isActionAir) {
      // Smoothly angle body along actual movement vector (3D depth feel!)
      const moveYaw = Math.atan2(p.vx, Math.max(0.35, Math.abs(p.vx) * 0.65 + p.vz * 0.35));
      targetYaw = clamp(moveYaw, -1.18, 1.18);
      if (Math.abs(p.vx) < 0.25) targetYaw = p.facing * 0.68;
    } else {
      targetYaw = p.facing * 0.56;
    }

    // Smooth 3D turning speed (fast & responsive, zero instant 1-frame snap!)
    const turnAlpha = 1 - Math.exp(-dt * (isActionAir ? 16 : 12));
    inst.facingYaw = lerpAngle(inst.facingYaw, targetYaw, turnAlpha);

    // 2. Smooth continuous Mixamo locomotion weights (idle <-> walk <-> run) matched to real floor speed!
    let wIdle = 0;
    let wWalk = 0;
    let wRun = 0;
    if (isActionAir || p.action === 'stumble' || p.action === 'gbPose' || p.action === 'celebrate') {
      wIdle = 1;
    } else if (isDefGuard) {
      // Natural stepping defense: idle when still, Mixamo walk stride when shuffling!
      wWalk = clamp01((spd - 0.18) / 1.1);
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
    inst.actIdle.setEffectiveWeight(wIdle / wSum);
    inst.actWalk.setEffectiveWeight(wWalk / wSum);
    inst.actRun.setEffectiveWeight(wRun / wSum);

    // Velocity-matched playback speeds -> ZERO foot sliding!
    inst.actIdle.setEffectiveTimeScale(1.0);
    inst.actWalk.setEffectiveTimeScale(clamp(spd / 1.55, 0.65, 2.1));
    inst.actRun.setEffectiveTimeScale(clamp(spd / 3.95, 0.75, 1.85));

    // Advance pure human Mixamo skeleton!
    inst.mixer.update(dt);

    inst.root.position.set(0, 0, 0);
    inst.root.rotation.set(0, inst.facingYaw, 0);
    inst.root.scale.set(inst.profile.sxz, inst.profile.sy, inst.profile.sxz);

    // Update dribble bounce phase continuously
    inst.dribblePhase += dt * (p.hasBall ? 6.8 + spd * 1.15 : 4.5);

    // 3. Apply NATURAL, non-zombie basketball action layer on top of pure Mixamo motion!
    const bounce = Math.sin(time * 3.8 + p.index * 1.5);
    const dribPump = Math.sin(inst.dribblePhase);
    let liftY = 0;

    if (p.action === 'dunk' || p.action === 'oopCatch') {
      const u = p.dunkScored ? Math.max(0.76, actionProgress(p)) : actionProgress(p);
      const gather = ss(0.0, 0.14, u) * (1 - ss(0.14, 0.26, u));
      const soar = ss(0.14, 0.36, u) * (1 - ss(0.84, 1.0, u));
      const cock = ss(0.16, 0.42, u) * (1 - ss(0.46, 0.62, u));
      const slam = ss(0.46, 0.66, u) * (1 - ss(0.88, 1.0, u));
      const land = ss(0.84, 1.0, u);
      const apex = ss(0.42, 0.54, u) * (1 - ss(0.56, 0.70, u));
      const thrust = ss(0.56, 0.72, u) * (1 - ss(0.86, 1.0, u));

      this.addRot(inst, 'mixamorigSpine', 0.16 * gather - 0.16 * cock + 0.14 * slam, -0.18 * cock + 0.10 * slam, 0);
      this.addRot(inst, 'mixamorigSpine1', -0.08 * cock + 0.08 * slam, 0, 0);

      // Explosive Jordan takeoff leg split
      this.aimBone(inst, 'mixamorigRightUpLeg', 'mixamorigRightLeg', -0.14, lerp(-0.92, 0.12, soar) + 0.20 * gather, lerp(0.15, 0.94, soar) + 0.50 * gather, 0.92);
      this.aimBone(inst, 'mixamorigRightLeg', 'mixamorigRightFoot', -0.10, -0.82, lerp(-0.15, -0.58, soar), 0.92);
      this.aimBone(inst, 'mixamorigLeftUpLeg', 'mixamorigLeftLeg', 0.14, lerp(-0.92, -0.68, soar), lerp(0.12, -0.72, soar) + 0.50 * gather, 0.92);
      this.aimBone(inst, 'mixamorigLeftLeg', 'mixamorigLeftFoot', 0.10, lerp(-0.96, -0.55, soar), lerp(-0.15, -0.82, soar), 0.92);

      // 4-stage overhead tomahawk arc (cock-back -> apex -> full-length forward slam!)
      const rUpX = -0.26 - 0.14 * cock - 0.18 * apex - 0.24 * thrust;
      const rUpY = lerp(-0.68, 0.96, cock) * (1 - apex - thrust) + 1.45 * apex + 0.45 * thrust - 0.80 * land;
      const rUpZ = lerp(0.42, -0.55, cock) * (1 - apex - thrust) + 0.18 * apex + 1.05 * thrust + 0.18 * land;
      const rFoX = -0.14 - 0.12 * apex - 0.22 * thrust;
      const rFoY = lerp(0.18, 0.88, cock) * (1 - apex - thrust) + 1.35 * apex + 0.22 * thrust - 0.62 * land;
      const rFoZ = lerp(0.72, -0.68, cock) * (1 - apex - thrust) + 0.32 * apex + 1.15 * thrust + 0.35 * land;
      this.aimBone(inst, 'mixamorigRightArm', 'mixamorigRightForeArm', rUpX, rUpY, rUpZ, 0.94);
      this.aimBone(inst, 'mixamorigRightForeArm', 'mixamorigRightHand', rFoX, rFoY, rFoZ, 0.94);

      // Tucked natural balance off-arm
      const lUpX = lerp(0.24, 0.44, soar);
      const lUpY = lerp(-0.88, -0.74, soar);
      const lUpZ = lerp(0.22, -0.26, soar);
      const lFoX = lerp(0.05, 0.32, soar);
      const lFoY = lerp(-0.62, -0.45, soar);
      const lFoZ = lerp(0.38, 0.22, soar);
      this.aimBone(inst, 'mixamorigLeftArm', 'mixamorigLeftForeArm', lUpX, lUpY, lUpZ, 0.88);
      this.aimBone(inst, 'mixamorigLeftForeArm', 'mixamorigLeftHand', lFoX, lFoY, lFoZ, 0.88);
      liftY = soar * 0.15;
    } else if (p.action === 'gather' || p.action === 'pumpFake' || p.action === 'shoot') {
      // Fluid 1-motion NBA jump shot (knee dip -> shooting pocket -> high-elbow gooseneck follow-through!)
      let dip = 0;
      let rise = 0;
      let rel = 0;
      if (p.action === 'gather') {
        const c = clamp01(p.shotCharge);
        dip = Math.sin(clamp01(c * 1.4) * Math.PI) * 0.85;
        rise = ss(0.35, 1.0, c) * 0.55;
      } else if (p.action === 'pumpFake') {
        const t = actionProgress(p);
        const lift = Math.sin(t * Math.PI);
        dip = 0.35 * (1 - lift);
        rise = 0.48 * lift;
      } else {
        const t = actionProgress(p);
        rise = 1 - ss(0.75, 1.0, t);
        rel = ss(0.08, 0.45, t) * (1 - ss(0.82, 1.0, t));
      }
      this.addRot(inst, 'mixamorigSpine', 0.18 * dip - 0.08 * rise, 0.06, 0);
      this.addRot(inst, 'mixamorigLeftUpLeg', -0.34 * dip - 0.08 * rise, 0, 0.06);
      this.addRot(inst, 'mixamorigLeftLeg', 0.62 * dip + 0.16 * rise, 0, 0);
      this.addRot(inst, 'mixamorigRightUpLeg', -0.34 * dip - 0.12 * rise, 0, -0.06);
      this.addRot(inst, 'mixamorigRightLeg', 0.62 * dip + 0.18 * rise, 0, 0);

      const rUpY = lerp(-0.62, 0.68, rise) + 0.36 * rel;
      const rUpZ = lerp(0.48, 0.68, rise) - 0.12 * rel;
      const rFoY = lerp(0.20, 0.96, rise) + 0.14 * rel;
      const rFoZ = lerp(0.76, 0.24, rise) + 0.42 * rel;
      this.aimBone(inst, 'mixamorigRightArm', 'mixamorigRightForeArm', -0.22, rUpY, rUpZ, 0.92);
      this.aimBone(inst, 'mixamorigRightForeArm', 'mixamorigRightHand', -0.08, rFoY, rFoZ, 0.92);
      this.aimBone(inst, 'mixamorigLeftArm', 'mixamorigLeftForeArm', lerp(0.28, 0.22, rise), lerp(-0.68, 0.38, rise), lerp(0.45, 0.80, rise), 0.86);
      this.aimBone(inst, 'mixamorigLeftForeArm', 'mixamorigLeftHand', lerp(-0.18, -0.26, rise), lerp(0.18, 0.78, rise), lerp(0.76, 0.46, rise), 0.86);
      liftY = rise * 0.12;
    } else if (p.action === 'block') {
      // Natural single-hand vertical NBA block swat (dominant hand high, off-arm balanced naturally!)
      const u = actionProgress(p);
      const load = ss(0.0, 0.16, u) * (1 - ss(0.16, 0.30, u));
      const air = ss(0.16, 0.42, u) * (1 - ss(0.76, 0.98, u));
      const swat = ss(0.40, 0.62, u) * (1 - ss(0.78, 0.98, u));
      this.addRot(inst, 'mixamorigSpine', 0.20 * load - 0.12 * air, -0.10 * air, 0);
      this.addRot(inst, 'mixamorigLeftUpLeg', -0.40 * load - 0.18 * air, 0, 0.08);
      this.addRot(inst, 'mixamorigLeftLeg', 0.68 * load + 0.30 * air, 0, 0);
      this.addRot(inst, 'mixamorigRightUpLeg', -0.40 * load - 0.24 * air, 0, -0.08);
      this.addRot(inst, 'mixamorigRightLeg', 0.68 * load + 0.38 * air, 0, 0);

      // Dominant right arm shoots straight up & swats forward
      this.aimBone(inst, 'mixamorigRightArm', 'mixamorigRightForeArm', lerp(-0.26, -0.14, air), lerp(-0.84, 0.98, air), lerp(0.18, 0.22 + 0.36 * swat, air), 0.92);
      this.aimBone(inst, 'mixamorigRightForeArm', 'mixamorigRightHand', lerp(-0.14, -0.08, air), lerp(-0.35, 0.98 - 0.22 * swat, air), lerp(0.45, 0.22 + 0.44 * swat, air), 0.92);
      // Off-arm stays natural near waist/ribs for balance (NOT robotic double-arm T-salute!)
      this.aimBone(inst, 'mixamorigLeftArm', 'mixamorigLeftForeArm', 0.38, -0.78, -0.12, 0.78);
      this.aimBone(inst, 'mixamorigLeftForeArm', 'mixamorigLeftHand', 0.24, -0.40, 0.36, 0.78);
      liftY = air * 0.14;
    } else if (p.action === 'steal' || p.action === 'shove') {
      // Dedicated quick athletic steal swipe OR explosive shoulder-check shove (NEVER reusing zombie defense!)
      const u = actionProgress(p);
      const lunge = Math.sin(u * Math.PI);
      const isShove = p.action === 'shove';
      this.addRot(inst, 'mixamorigSpine', (isShove ? 0.28 : 0.22) * lunge, (isShove ? 0.14 : -0.18) * lunge, 0);
      this.addRot(inst, 'mixamorigLeftUpLeg', -0.24 * lunge, 0, 0.10);
      this.addRot(inst, 'mixamorigLeftLeg', 0.40 * lunge, 0, 0);
      if (isShove) {
        // Compact explosive two-hand/forearm push!
        this.aimBone(inst, 'mixamorigRightArm', 'mixamorigRightForeArm', -0.36, -0.58, 0.65 * lunge + 0.2, 0.85);
        this.aimBone(inst, 'mixamorigRightForeArm', 'mixamorigRightHand', -0.12, 0.12, 0.95, 0.85);
        this.aimBone(inst, 'mixamorigLeftArm', 'mixamorigLeftForeArm', 0.36, -0.58, 0.65 * lunge + 0.2, 0.85);
        this.aimBone(inst, 'mixamorigLeftForeArm', 'mixamorigLeftHand', 0.12, 0.12, 0.95, 0.85);
      } else {
        // Quick single-arm low poke swipe at the ball!
        this.aimBone(inst, 'mixamorigRightArm', 'mixamorigRightForeArm', -0.26, -0.72, 0.64 * lunge + 0.1, 0.86);
        this.aimBone(inst, 'mixamorigRightForeArm', 'mixamorigRightHand', 0.12 * lunge, -0.45, 0.86, 0.86);
        this.aimBone(inst, 'mixamorigLeftArm', 'mixamorigLeftForeArm', 0.36, -0.84, -0.16 * lunge, 0.72);
        this.aimBone(inst, 'mixamorigLeftForeArm', 'mixamorigLeftHand', 0.22, -0.52, 0.28, 0.72);
      }
    } else if (p.action === 'trick' || p.action === 'pass' || p.action === 'inbound') {
      // Explosive athletic shoulder-fake & fluid crossover sweep (no stiff leg locks!)
      const u = actionProgress(p);
      const wave = Math.sin(u * Math.PI * 2);
      const dip = Math.sin(u * Math.PI);
      this.addRot(inst, 'mixamorigSpine', 0.18 * dip, -wave * 0.20, -wave * 0.10);
      this.addRot(inst, 'mixamorigLeftUpLeg', -0.26 * dip, 0, 0.10 * dip);
      this.addRot(inst, 'mixamorigLeftLeg', 0.44 * dip, 0, 0);
      this.addRot(inst, 'mixamorigRightUpLeg', -0.26 * dip, 0, -0.10 * dip);
      this.addRot(inst, 'mixamorigRightLeg', 0.44 * dip, 0, 0);
      this.aimBone(inst, 'mixamorigRightArm', 'mixamorigRightForeArm', -0.26, -0.90, 0.22, 0.86);
      this.aimBone(inst, 'mixamorigRightForeArm', 'mixamorigRightHand', 0.20 + wave * 0.46, -0.54 - dip * 0.14, 0.56, 0.88);
      this.aimBone(inst, 'mixamorigLeftArm', 'mixamorigLeftForeArm', 0.34, -0.86, 0.14, 0.68);
      this.aimBone(inst, 'mixamorigLeftForeArm', 'mixamorigLeftHand', -0.10 + wave * 0.18, -0.50, 0.46, 0.68);
    } else if (p.action === 'stumble') {
      // Natural backpedal loss-of-balance stagger recovering cleanly!
      const u = clamp01(1 - p.stumbleTimer / 1.25);
      const stag = Math.sin(u * Math.PI);
      const wob = Math.sin(u * Math.PI * 3);
      this.addRot(inst, 'mixamorigSpine', -0.24 * stag, wob * 0.18, stag * 0.12);
      this.addRot(inst, 'mixamorigLeftUpLeg', -0.22 * stag, 0, 0.12 * stag);
      this.addRot(inst, 'mixamorigLeftLeg', 0.36 * stag, 0, 0);
      this.aimBone(inst, 'mixamorigRightArm', 'mixamorigRightForeArm', -0.56, -0.52 + wob * 0.18, 0.32, 0.78);
      this.aimBone(inst, 'mixamorigRightForeArm', 'mixamorigRightHand', -0.28, 0.28 + wob * 0.22, 0.52, 0.78);
      this.aimBone(inst, 'mixamorigLeftArm', 'mixamorigLeftForeArm', 0.56, -0.52 - wob * 0.18, 0.32, 0.78);
      this.aimBone(inst, 'mixamorigLeftForeArm', 'mixamorigLeftHand', 0.28, 0.24 - wob * 0.22, 0.52, 0.78);
    } else if (p.action === 'gbPose' || p.action === 'celebrate') {
      // Hyped athletic fist-pump celebration!
      const pump = Math.sin(time * 10);
      this.addRot(inst, 'mixamorigSpine', -0.08, 0, 0);
      this.aimBone(inst, 'mixamorigRightArm', 'mixamorigRightForeArm', -0.45, 0.65 + pump * 0.18, 0.30, 0.88);
      this.aimBone(inst, 'mixamorigRightForeArm', 'mixamorigRightHand', -0.15, 0.92, 0.24, 0.88);
      this.aimBone(inst, 'mixamorigLeftArm', 'mixamorigLeftForeArm', 0.42, -0.78, 0.10, 0.75);
      this.aimBone(inst, 'mixamorigLeftForeArm', 'mixamorigLeftHand', 0.22, -0.25, 0.45, 0.75);
    } else if (isDefGuard) {
      // NATURAL LOW ATHLETIC NBA DEFENSE (ZERO raised cactus arm, ZERO zombie reach!)
      // Mixamo's natural walk/idle stride drives feet & arm swing; subtle crouch + relaxed bent elbows near hips!
      const step = Math.sin(time * (4.5 + spd * 1.2) + p.index);
      const pump = Math.cos(time * (4.5 + spd * 1.2) + p.index);
      this.addRot(inst, 'mixamorigLeftUpLeg', -0.28, 0, 0.13);
      this.addRot(inst, 'mixamorigLeftLeg', 0.46, 0, 0);
      this.addRot(inst, 'mixamorigRightUpLeg', -0.28, 0, -0.13);
      this.addRot(inst, 'mixamorigRightLeg', 0.46, 0, 0);
      this.addRot(inst, 'mixamorigSpine', 0.16, step * 0.07, 0);
      // Relaxed bent elbows near waist/ribs, swinging naturally with each step!
      this.aimBone(inst, 'mixamorigRightArm', 'mixamorigRightForeArm', -0.40, -0.88, 0.08 - step * 0.15, 0.56);
      this.aimBone(inst, 'mixamorigRightForeArm', 'mixamorigRightHand', -0.32, -0.42 + pump * 0.16, 0.44, 0.60);
      this.aimBone(inst, 'mixamorigLeftArm', 'mixamorigLeftForeArm', 0.40, -0.88, 0.08 + step * 0.15, 0.56);
      this.aimBone(inst, 'mixamorigLeftForeArm', 'mixamorigLeftHand', 0.32, -0.42 - pump * 0.16, 0.44, 0.60);
    } else if (p.hasBall) {
      // NATURAL BALL-HANDLER: pure Mixamo stride + 100% free swinging left off-arm + rhythmic right-hand dribble!
      if (spd < 0.45) {
        // Stationary relaxed athletic stance with subtle waist dribble!
        this.addRot(inst, 'mixamorigLeftUpLeg', -0.14 - bounce * 0.05, 0, 0.05);
        this.addRot(inst, 'mixamorigLeftLeg', 0.26 + bounce * 0.09, 0, 0);
        this.addRot(inst, 'mixamorigRightUpLeg', -0.12 - bounce * 0.05, 0, -0.05);
        this.addRot(inst, 'mixamorigRightLeg', 0.24 + bounce * 0.09, 0, 0);
        this.addRot(inst, 'mixamorigSpine', 0.06 + bounce * 0.02, 0, 0);
      } else {
        this.addRot(inst, 'mixamorigSpine', 0.06, -0.03, 0);
      }
      // Only gently guide right dribbling arm; leave left arm 100% natural from Mixamo!
      this.aimBone(inst, 'mixamorigRightArm', 'mixamorigRightForeArm', -0.25, -0.92, 0.18, 0.80);
      this.aimBone(inst, 'mixamorigRightForeArm', 'mixamorigRightHand', -0.16, -0.62 + dribPump * 0.42, 0.54, 0.86);
    } else {
      // PURE NATURAL OFF-BALL ATHLETE (idle -> walk -> run driven 100% by Mixamo mocap!)
      if (spd < 0.45) {
        // Gentle athletic ready knee bounce, arms stay 100% relaxed from Mixamo idle!
        this.addRot(inst, 'mixamorigLeftUpLeg', -0.10 - bounce * 0.04, 0, 0.04);
        this.addRot(inst, 'mixamorigLeftLeg', 0.20 + bounce * 0.07, 0, 0);
        this.addRot(inst, 'mixamorigRightUpLeg', -0.10 - bounce * 0.04, 0, -0.04);
        this.addRot(inst, 'mixamorigRightLeg', 0.20 + bounce * 0.07, 0, 0);
        this.addRot(inst, 'mixamorigSpine', 0.04 + bounce * 0.02, 0, 0);
      } else {
        this.addRot(inst, 'mixamorigSpine1', 0.05 * clamp01(spd / 5.0), 0, 0);
      }
    }

    // 4. Smooth frame-to-frame per-bone quaternion slerp -> ZERO snapping across ANY state change!
    if (!inst.initializedQuats) {
      for (let i = 0; i < inst.boneList.length; i++) {
        inst.prevQuats[i].copy(inst.boneList[i].quaternion);
      }
      inst.initializedQuats = true;
    } else {
      const slerpAlpha = 1 - Math.exp(-dt * 20);
      for (let i = 0; i < inst.boneList.length; i++) {
        inst.prevQuats[i].slerp(inst.boneList[i].quaternion, slerpAlpha);
        inst.boneList[i].quaternion.copy(inst.prevQuats[i]);
      }
    }

    this.groundFeet(inst, liftY);

    // 5. Project exact live 3D hand, head, and neck positions into normalized [0..1] rig space!
    const handBone = inst.bones['mixamorigRightHand'];
    const headBone = inst.bones['mixamorigHead'];
    const neckBone = inst.bones['mixamorigNeck'];

    let handNorm: [number, number] = [0.58, 0.52];
    let headNorm: [number, number] = [0.5, 0.24];
    let headTilt = 0;

    if (handBone) {
      handBone.getWorldPosition(this._handPos);
      this._handPos.project(this.camera);
      handNorm = [(this._handPos.x + 1) * 0.5, (1 - this._handPos.y) * 0.5];
    }
    if (headBone && neckBone) {
      headBone.getWorldPosition(this._headPos);
      neckBone.getWorldPosition(this._neckPos);
      this._headPos.y += 0.065;
      this._headPos.project(this.camera);
      this._neckPos.project(this.camera);
      headNorm = [(this._headPos.x + 1) * 0.5, (1 - this._headPos.y) * 0.5];
      headTilt = clamp(
        Math.atan2(this._headPos.x - this._neckPos.x, Math.max(0.04, this._headPos.y - this._neckPos.y)) * 0.42,
        -0.18,
        0.18,
      );
    }

    inst.lastResult = {
      canvas: this.renderer!.domElement,
      w: RIG_W,
      h: RIG_H,
      footY: this.groundFootY,
      hand: handNorm,
      head: headNorm,
      headTilt,
      headFacing: Math.sin(inst.facingYaw) >= 0 ? 1 : -1,
    };
  }
}
