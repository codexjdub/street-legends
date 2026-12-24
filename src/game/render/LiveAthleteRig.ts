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

interface AthleteArchetype {
  team: 0 | 1;
  num: string;
  word: string;
  skin: string;
  jersey: string;
  trim: string;
  shorts: string;
  shoe: string;
  shoeAcc: string;
  sy: number;
  sxz: number;
  upperBulk: number;
  armBulk: number;
  shortsBag: number;
  /** 0 = none, 1 = right full sleeve, -1 = left full sleeve, 2 = right shooter elbow sleeve */
  armSleeve: number;
  /** 0 = bare legs, 1 = single knee sleeve, 2 = full dual 3/4 compression tights */
  legGear: number;
  /** 0 = none, 1 = forearm straps, 2 = dual bicep power bands */
  bicepBands: number;
}

// 6 DISTINCT NBA STREET / NBA JAM ARCHETYPES — exact head-sampled skin tones + unmistakable heights, builds & gear!
const ARCHETYPES: Record<string, AthleteArchetype> = {
  silk: {
    team: 0,
    num: '1',
    word: 'RUCKER',
    skin: '#9a5d3e',
    jersey: '#1b1f2b',
    trim: '#f5b52e',
    shorts: '#f0ac22',
    shoe: '#f6f2ea',
    shoeAcc: '#f5b52e',
    sy: 0.93,
    sxz: 0.94,
    upperBulk: 0.85,
    armBulk: 0.80,
    shortsBag: 1.0,
    armSleeve: 1,
    legGear: 0,
    bicepBands: 0,
  },
  stretch: {
    team: 0,
    num: '7',
    word: 'RUCKER',
    skin: '#965c42',
    jersey: '#1b1f2b',
    trim: '#f5b52e',
    shorts: '#f0ac22',
    shoe: '#f5b52e',
    shoeAcc: '#181b24',
    sy: 1.11,
    sxz: 0.96,
    upperBulk: 0.98,
    armBulk: 0.88,
    shortsBag: 1.15,
    armSleeve: 0,
    legGear: 1,
    bicepBands: 1,
  },
  brickhouse: {
    team: 0,
    num: '34',
    word: 'RUCKER',
    skin: '#96593e',
    jersey: '#1b1f2b',
    trim: '#f5b52e',
    shorts: '#181b24',
    shoe: '#181b24',
    shoeAcc: '#f5b52e',
    sy: 1.03,
    sxz: 1.15,
    upperBulk: 1.55,
    armBulk: 1.65,
    shortsBag: 1.25,
    armSleeve: 0,
    legGear: 2,
    bicepBands: 2,
  },
  bonafide: {
    team: 1,
    num: '3',
    word: 'BLACKTOP',
    skin: '#c27a4f',
    jersey: '#f6f2ea',
    trim: '#dc2635',
    shorts: '#d82433',
    shoe: '#dc2635',
    shoeAcc: '#f6f2ea',
    sy: 0.94,
    sxz: 0.95,
    upperBulk: 0.88,
    armBulk: 0.82,
    shortsBag: 1.05,
    armSleeve: -1,
    legGear: 0,
    bicepBands: 0,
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
    sy: 1.03,
    sxz: 1.01,
    upperBulk: 1.12,
    armBulk: 1.05,
    shortsBag: 1.10,
    armSleeve: 2,
    legGear: 1,
    bicepBands: 0,
  },
  djtitan: {
    team: 1,
    num: '34',
    word: 'BLACKTOP',
    skin: '#94583f',
    jersey: '#f6f2ea',
    trim: '#dc2635',
    shorts: '#1a1d26',
    shoe: '#1a1d26',
    shoeAcc: '#dc2635',
    sy: 1.09,
    sxz: 1.17,
    upperBulk: 1.65,
    armBulk: 1.72,
    shortsBag: 1.30,
    armSleeve: 0,
    legGear: 2,
    bicepBands: 2,
  },
};

const RIG_W = 336;
const RIG_H = 392;
const LIGHT_DIR = new THREE.Vector3(0.12, 0.68, 0.72).normalize();
const RIM_DIR = new THREE.Vector3(-0.38, 0.52, -0.76).normalize();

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

function makeNumberTex(
  numStr: string,
  teamWord: string,
  fgHex: string,
  outlineHex: string,
  wordHex: string,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 512, 512);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.font = '900 66px Impact, "Arial Black", sans-serif';
  g.strokeStyle = outlineHex;
  g.lineWidth = 16;
  g.strokeText(teamWord, 256, 112);
  g.fillStyle = wordHex;
  g.fillText(teamWord, 256, 112);

  g.font = '900 250px Impact, "Arial Black", sans-serif';
  g.strokeStyle = outlineHex;
  g.lineWidth = 34;
  g.strokeText(numStr, 256, 315);
  g.strokeStyle = wordHex;
  g.lineWidth = 12;
  g.strokeText(numStr, 256, 315);
  g.fillStyle = fgHex;
  g.fillText(numStr, 256, 315);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Shared vertex sculpting snippet applied identically to both graphic-novel color pass and BackSide comic ink outline! */
function getSculptVertexGLSL(extraExtrude: number): string {
  return `
      vBindPos = position;
      float yn = (position.y - uMinY) / uHeight;
      float ax = abs(position.x);

      if (yn > 0.855) {
        transformed = vec3(0.0, uMinY + uHeight * 0.84, 0.0);
      } else {
        // Masculine NBA V-taper scaled distinctly per roster archetype!
        float upperBody = smoothstep(0.56, 0.74, yn) * (1.0 - smoothstep(0.83, 0.86, yn));
        float chestDepth = smoothstep(0.60, 0.75, yn) * (1.0 - smoothstep(0.82, 0.85, yn)) * (1.0 - smoothstep(0.16, 0.24, ax));
        transformed.x *= 1.0 + upperBody * (0.22 * uUpperBulk);
        transformed.z *= 1.0 + chestDepth * (0.20 * uUpperBulk);

        // Straight masculine untucked jersey torso (no female hourglass curve!)
        float waistStraight = exp(-pow((yn - 0.58) / 0.075, 2.0)) * (1.0 - smoothstep(0.16, 0.22, ax));
        transformed.x *= 1.0 + waistStraight * (0.18 * uUpperBulk);
        transformed.z *= 1.0 + waistStraight * (0.13 * uUpperBulk);

        // Slim athletic male hips so shoulders dominate!
        float hipSlim = exp(-pow((yn - 0.475) / 0.07, 2.0)) * (1.0 - smoothstep(0.19, 0.26, ax));
        transformed.x *= 1.0 - hipSlim * 0.13;
        transformed.z *= 1.0 - hipSlim * 0.14;

        // Distinct muscular deltoids, biceps & forearms per build
        float armZone = smoothstep(0.18, 0.25, ax) * (1.0 - smoothstep(0.45, 0.52, ax)) * smoothstep(0.50, 0.70, yn);
        float deltZone = smoothstep(0.17, 0.24, ax) * (1.0 - smoothstep(0.29, 0.35, ax)) * smoothstep(0.71, 0.79, yn);

        // Straight loose basketball shorts drape + heavyweight quads
        float shortsHem = smoothstep(0.44, 0.29, yn) * smoothstep(0.265, 0.315, yn) * (1.0 - smoothstep(0.18, 0.24, ax));
        float quadBulk = smoothstep(0.28, 0.40, yn) * (1.0 - smoothstep(0.45, 0.51, yn)) * max(0.0, uUpperBulk - 1.15);

        // Chunky size-15 retro high-top basketball sneakers
        float shoeZone = 1.0 - smoothstep(0.048, 0.075, yn);
        if (shoeZone > 0.05) {
          transformed.z *= 1.0 + shoeZone * 0.16;
          transformed.x += sign(position.x) * shoeZone * 0.008;
        }

        float ang = atan(position.z, position.x);
        float pleats = sin(ang * 7.0) * 0.0035 * shortsHem;
        transformed += normalize(objectNormal) * (
          deltZone * (0.017 * uArmBulk) +
          armZone * (0.013 * uArmBulk) +
          shortsHem * (0.017 * uShortsBag) +
          quadBulk * 0.015 +
          shoeZone * 0.020 +
          pleats +
          ${extraExtrude.toFixed(4)}
        );
      }
  `;
}

function createHumanAthleteMaterial(
  p: AthleteArchetype,
  minY: number,
  height: number,
): THREE.MeshBasicMaterial {
  const uniforms = {
    uSkin: { value: hexToVec3(p.skin) },
    uJersey: { value: hexToVec3(p.jersey) },
    uTrim: { value: hexToVec3(p.trim) },
    uShorts: { value: hexToVec3(p.shorts) },
    uShoe: { value: hexToVec3(p.shoe) },
    uShoeAcc: { value: hexToVec3(p.shoeAcc) },
    uNumTex: {
      value: makeNumberTex(
        p.num,
        p.word,
        p.team === 0 ? '#f5b52e' : '#dc2635',
        '#0d0e14',
        p.team === 0 ? '#fff6dc' : '#1a1d28',
      ),
    },
    uLightDir: { value: LIGHT_DIR },
    uRimDir: { value: RIM_DIR },
    uMinY: { value: minY },
    uHeight: { value: height },
    uUpperBulk: { value: p.upperBulk },
    uArmBulk: { value: p.armBulk },
    uShortsBag: { value: p.shortsBag },
    uArmSleeve: { value: p.armSleeve },
    uLegGear: { value: p.legGear },
    uBicepBands: { value: p.bicepBands },
  };

  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBindPos;
varying vec3 vWorldNormal;
varying vec3 vViewDir;
uniform float uMinY;
uniform float uHeight;
uniform float uUpperBulk;
uniform float uArmBulk;
uniform float uShortsBag;
`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${getSculptVertexGLSL(0.0)}`)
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
          skinM = bindMatrixInverse * skinM * bindMatrix;
          nObj = (skinM * vec4(nObj, 0.0)).xyz;
        #endif
        vWorldNormal = normalize(mat3(modelMatrix) * nObj);
        vViewDir = normalize(cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz);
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
uniform vec3 uShorts; uniform vec3 uShoe; uniform vec3 uShoeAcc;
uniform sampler2D uNumTex;
uniform vec3 uLightDir; uniform vec3 uRimDir;
uniform float uMinY; uniform float uHeight;
uniform float uArmSleeve; uniform float uLegGear; uniform float uBicepBands;
`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        float yn = (vBindPos.y - uMinY) / uHeight;
        if (yn > 0.852) discard;
        float ax = abs(vBindPos.x);
        float bz = vBindPos.z;
        vec3 baseCol = uSkin;
        float isSkin = 1.0;

        if (yn < 0.076) {
          isSkin = 0.0;
          baseCol = uShoe;
          if (yn < 0.022) baseCol = vec3(0.92, 0.90, 0.86);
          else if (yn < 0.030) baseCol = uShoeAcc;
          else if (yn > 0.056 && yn < 0.072) baseCol = uShoeAcc;
          else if (bz > 0.015 && yn > 0.030 && yn < 0.056) {
            float lace = step(0.45, fract(yn * 105.0));
            baseCol = mix(uShoe, vec3(0.94, 0.92, 0.88), lace * 0.85);
          }
        } else if (yn < 0.145) {
          isSkin = 0.0;
          baseCol = vec3(0.92, 0.90, 0.86);
          if ((yn > 0.120 && yn < 0.129) || (yn > 0.104 && yn < 0.112)) baseCol = uTrim;
        } else if (yn < 0.292) {
          if (uLegGear > 1.5 && yn > 0.165) {
            isSkin = 0.0;
            baseCol = vec3(0.035, 0.04, 0.06);
            if (yn < 0.178) baseCol = uTrim;
          } else if (uLegGear > 0.5 && uLegGear < 1.5 && vBindPos.x > 0.01 && yn > 0.215) {
            isSkin = 0.0;
            baseCol = mix(uJersey, vec3(0.03, 0.035, 0.055), 0.55);
            if (yn < 0.226) baseCol = uTrim;
          }
        } else if (yn < 0.525) {
          isSkin = 0.0;
          baseCol = uShorts;
          if (yn < 0.306) baseCol = uTrim;
          else if (yn < 0.314) baseCol = vec3(0.96, 0.95, 0.92);
          else if (yn > 0.510) baseCol = uJersey;
          else if (ax > 0.142 && abs(bz) < 0.042) {
            baseCol = uTrim;
            if (abs(bz) > 0.032) baseCol = vec3(0.96, 0.95, 0.92);
          }
        } else if (yn < 0.835 && ax < 0.185) {
          float neckDist = length(vec2(vBindPos.x * 1.10, (yn - 0.835) * 1.60));
          float armCut = smoothstep(0.148, 0.178, ax) * smoothstep(0.68, 0.77, yn);
          if (neckDist < 0.086 && bz > -0.02) {
            baseCol = uSkin;
          } else if (neckDist < 0.112 && bz > -0.03) {
            isSkin = 0.0;
            baseCol = uTrim;
          } else if (armCut > 0.55 && ax > 0.158) {
            baseCol = uSkin;
          } else {
            isSkin = 0.0;
            baseCol = uJersey;
            if (yn < 0.536) baseCol = uTrim;
            else if (ax > 0.132 && yn < 0.70 && abs(bz) < 0.044) {
              baseCol = uTrim;
              if (abs(bz) > 0.034) baseCol = vec3(0.96, 0.95, 0.92);
            }
            if (yn > 0.62 && yn < 0.785 && ax < 0.125) {
              if (bz > 0.02) {
                vec2 nuv = vec2((vBindPos.x / 0.25) + 0.5, (yn - 0.62) / 0.165);
                vec4 ns = texture2D(uNumTex, nuv);
                baseCol = mix(baseCol, ns.rgb, ns.a);
              } else if (bz < -0.02) {
                vec2 nuv = vec2((-vBindPos.x / 0.25) + 0.5, (yn - 0.62) / 0.165);
                vec4 ns = texture2D(uNumTex, nuv);
                baseCol = mix(baseCol, ns.rgb, ns.a);
              }
            }
          }
        } else {
          if (uArmSleeve > 0.5 && uArmSleeve < 1.5 && vBindPos.x < -0.22 && vBindPos.x > -0.45) {
            isSkin = 0.0;
            baseCol = vec3(0.035, 0.04, 0.06);
            if (vBindPos.x > -0.24 || vBindPos.x < -0.435) baseCol = uTrim;
          } else if (uArmSleeve < -0.5 && vBindPos.x > 0.22 && vBindPos.x < 0.45) {
            isSkin = 0.0;
            baseCol = vec3(0.92, 0.90, 0.86);
            if (vBindPos.x < 0.24 || vBindPos.x > 0.435) baseCol = uTrim;
          } else if (uArmSleeve > 1.5 && vBindPos.x < -0.27 && vBindPos.x > -0.39) {
            isSkin = 0.0;
            baseCol = uTrim;
            if (vBindPos.x > -0.285 || vBindPos.x < -0.375) baseCol = vec3(0.95, 0.94, 0.91);
          }
          if (uBicepBands > 1.5 && ax > 0.255 && ax < 0.295) {
            isSkin = 0.0;
            baseCol = uTrim;
          } else if (uBicepBands > 0.5 && uBicepBands < 1.5 && ax > 0.375 && ax < 0.415) {
            isSkin = 0.0;
            baseCol = uTrim;
          }
        }

        vec3 N = normalize(vWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 V = normalize(vViewDir);
        float ndl = dot(N, uLightDir);
        float band1 = smoothstep(-0.50, -0.18, ndl);
        float band2 = smoothstep(0.22, 0.44, ndl);
        vec3 shadowTint = mix(vec3(0.80, 0.77, 0.80), vec3(0.56, 0.40, 0.34), isSkin);
        vec3 midTint    = vec3(0.98, 0.96, 0.94);
        vec3 litTint    = vec3(1.12, 1.08, 1.02);
        vec3 shade = mix(shadowTint, midTint, band1);
        shade = mix(shade, litTint, band2);

        vec3 H = normalize(uLightDir + V);
        float spec = smoothstep(0.84, 0.92, max(0.0, dot(N, H))) * (isSkin > 0.5 ? 0.18 : 0.05);
        float rim = smoothstep(0.60, 0.78, 1.0 - max(0.0, dot(N, V))) * smoothstep(-0.1, 0.4, dot(N, uRimDir)) * 0.20;
        outgoingLight = baseCol * shade + vec3(1.0, 0.88, 0.70) * (spec + rim);

        float fresInk = smoothstep(0.24, 0.10, max(0.0, dot(N, V)));
        outgoingLight = mix(outgoingLight, vec3(0.012, 0.012, 0.020), fresInk * 0.62);
        #include <opaque_fragment>
      `,
      );
  };
  return mat;
}

function createHumanOutlineMaterial(
  p: AthleteArchetype,
  minY: number,
  height: number,
): THREE.MeshBasicMaterial {
  const uniforms = {
    uMinY: { value: minY },
    uHeight: { value: height },
    uUpperBulk: { value: p.upperBulk },
    uArmBulk: { value: p.armBulk },
    uShortsBag: { value: p.shortsBag },
  };
  const mat = new THREE.MeshBasicMaterial({
    color: 0x0e0d14,
    side: THREE.BackSide,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBindPos;
uniform float uMinY;
uniform float uHeight;
uniform float uUpperBulk;
uniform float uArmBulk;
uniform float uShortsBag;
`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${getSculptVertexGLSL(0.0082)}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBindPos;\nuniform float uMinY;\nuniform float uHeight;')
      .replace(
        '#include <opaque_fragment>',
        'if (((vBindPos.y - uMinY) / uHeight) > 0.852) discard;\n#include <opaque_fragment>',
      );
  };
  return mat;
}

interface PlayerRigInstance {
  // Visible real CC0 MakeHuman anatomical NBA athlete
  root: THREE.Object3D;
  profile: AthleteArchetype;
  bones: Record<string, THREE.Bone>;
  boneList: THREE.Bone[];
  restQuats: THREE.Quaternion[];
  prevQuats: THREE.Quaternion[];
  initializedQuats: boolean;
  // Invisible Mixamo mocap driver skeleton (zero meshes rendered!)
  driverRoot: THREE.Object3D;
  driverBones: Record<string, THREE.Bone>;
  mixer: THREE.AnimationMixer;
  actIdle: THREE.AnimationAction;
  actWalk: THREE.AnimationAction;
  actRun: THREE.AnimationAction;
  // Smooth continuous state
  facingYaw: number;
  speedSmooth: number;
  dribblePhase: number;
  lastUpdateTime: number;
  lastResult: LiveRenderResult | null;
}

export class LiveAthleteRig {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private driverScene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private groundFootY = 0.8847;
  private ready = false;
  private instances = new Map<string, PlayerRigInstance>();

  // Scratch math objects (zero per-frame GC!)
  private _p0 = new THREE.Vector3();
  private _p1 = new THREE.Vector3();
  private _d0 = new THREE.Vector3();
  private _d1 = new THREE.Vector3();
  private _curDir = new THREE.Vector3();
  private _desDir = new THREE.Vector3();
  private _deltaQ = new THREE.Quaternion();
  private _parentQ = new THREE.Quaternion();
  private _curWorldQ = new THREE.Quaternion();
  private _rootQ = new THREE.Quaternion();
  private _targetLocalQ = new THREE.Quaternion();
  private _lf = new THREE.Vector3();
  private _rf = new THREE.Vector3();
  private _lb = new THREE.Vector3();
  private _rb = new THREE.Vector3();
  private _handPos = new THREE.Vector3();
  private _headPos = new THREE.Vector3();
  private _neckPos = new THREE.Vector3();

  constructor() {
    this.camera = new THREE.PerspectiveCamera(30, RIG_W / RIG_H, 0.1, 40);
    this.camera.position.set(0.18, 1.54, 5.45);
    this.camera.lookAt(0, 1.08, 0);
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
      this.renderer = null;
      return;
    }

    this.loadModels();
  }

  isReady(): boolean {
    return this.ready && this.renderer !== null;
  }

  private async loadModels(): Promise<void> {
    try {
      const loader = new GLTFLoader();
      const [athleteGltf, mixamoGltf] = await Promise.all([
        loader.loadAsync('./assets/models/athlete.glb'),
        loader.loadAsync('./assets/models/Xbot.glb'),
      ]);

      const clipIdle = mixamoGltf.animations.find((a) => a.name === 'idle') ?? mixamoGltf.animations[0];
      const clipWalk = mixamoGltf.animations.find((a) => a.name === 'walk') ?? clipIdle;
      const clipRun = mixamoGltf.animations.find((a) => a.name === 'run') ?? clipWalk;

      // Measure CC0 MakeHuman athlete bind bounds once
      athleteGltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(athleteGltf.scene);
      const size = new THREE.Vector3();
      box.getSize(size);
      const minY = box.min.y;
      const height = Math.max(1.0, size.y);

      const ids = Object.keys(ARCHETYPES);
      for (let idx = 0; idx < ids.length; idx++) {
        const id = ids[idx];
        const profile = ARCHETYPES[id];

        // 1. Visible sculpted CC0 MakeHuman real anatomical NBA athlete!
        const root = SkeletonUtils.clone(athleteGltf.scene);
        root.visible = false;
        this.scene.add(root);

        const bones: Record<string, THREE.Bone> = {};
        const boneList: THREE.Bone[] = [];
        const skinnedMeshes: THREE.SkinnedMesh[] = [];
        root.traverse((obj) => {
          if ((obj as THREE.Bone).isBone) {
            const b = obj as THREE.Bone;
            bones[b.name] = b;
            boneList.push(b);
          }
          if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
            skinnedMeshes.push(obj as THREE.SkinnedMesh);
          }
        });

        const bodyMat = createHumanAthleteMaterial(profile, minY, height);
        const outlineMat = createHumanOutlineMaterial(profile, minY, height);
        for (const sm of skinnedMeshes) {
          sm.material = bodyMat;
          sm.frustumCulled = false;
          if (sm.parent) {
            const outMesh = new THREE.SkinnedMesh(sm.geometry, outlineMat);
            outMesh.bind(sm.skeleton, sm.bindMatrix);
            outMesh.frustumCulled = false;
            sm.parent.add(outMesh);
          }
        }

        // 2. Invisible lightweight Mixamo mocap driver skeleton (zero meshes rendered!)
        const driverRoot = SkeletonUtils.clone(mixamoGltf.scene);
        driverRoot.visible = false;
        this.driverScene.add(driverRoot);
        const driverBones: Record<string, THREE.Bone> = {};
        driverRoot.traverse((obj) => {
          if ((obj as THREE.Bone).isBone) {
            driverBones[obj.name] = obj as THREE.Bone;
          }
        });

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

        this.instances.set(id, {
          root,
          profile,
          bones,
          boneList,
          restQuats: boneList.map((b) => b.quaternion.clone()),
          prevQuats: boneList.map((b) => b.quaternion.clone()),
          initializedQuats: false,
          driverRoot,
          driverBones,
          mixer,
          actIdle,
          actWalk,
          actRun,
          facingYaw: profile.team === 0 ? 0.56 : -0.56,
          speedSmooth: 0,
          dribblePhase: idx * 1.1,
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

  private retargetLimb(
    inst: PlayerRigInstance,
    srcA: string,
    srcB: string,
    dstA: string,
    dstB: string,
    blend = 1.0,
  ): void {
    const sA = inst.driverBones[srcA];
    const sB = inst.driverBones[srcB];
    if (!sA || !sB) return;
    sA.getWorldPosition(this._d0);
    sB.getWorldPosition(this._d1);
    this._d1.sub(this._d0);
    if (this._d1.lengthSq() < 1e-6) return;
    this._d1.normalize();
    this.aimBone(inst, dstA, dstB, this._d1.x, this._d1.y, this._d1.z, blend);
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
    const lf = inst.bones['foot_l'];
    const rf = inst.bones['foot_r'];
    const lb = inst.bones['ball_l'];
    const rb = inst.bones['ball_r'];
    if (!lf || !rf) return;
    lf.getWorldPosition(this._lf);
    rf.getWorldPosition(this._rf);
    let minY = Math.min(this._lf.y - 0.085, this._rf.y - 0.085);
    if (lb && rb) {
      lb.getWorldPosition(this._lb);
      rb.getWorldPosition(this._rb);
      minY = Math.min(minY, this._lb.y - 0.032, this._rb.y - 0.032);
    }
    inst.root.position.y += liftY - minY;
    inst.root.updateMatrixWorld(true);
  }

  renderPlayer(
    p: PlayerState,
    time: number,
    onDefense: boolean,
    renderPixels = true,
  ): LiveRenderResult | null {
    if (!this.ready || !this.renderer) return null;
    const inst = this.instances.get(p.profile.id);
    if (!inst) return null;

    if (inst.lastUpdateTime !== time) {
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

    const isActionAir =
      p.action === 'dunk' ||
      p.action === 'oopCatch' ||
      p.action === 'shoot' ||
      p.action === 'gather' ||
      p.action === 'pumpFake' ||
      p.action === 'block';
    const isDefGuard =
      onDefense && !p.hasBall && p.y <= 0.05 && (p.action === 'run' || p.action === 'idle') && spd < 4.5;

    // 1. Smooth 3D turning (never mirrors jersey numbers backwards!)
    let targetYaw: number;
    if (p.action === 'dunk' || p.action === 'oopCatch') {
      const u = p.dunkScored ? Math.max(0.76, actionProgress(p)) : actionProgress(p);
      const soar = ss(0.14, 0.36, u) * (1 - ss(0.84, 1.0, u));
      const slam = ss(0.46, 0.66, u) * (1 - ss(0.88, 1.0, u));
      targetYaw = p.facing * (0.82 + soar * 0.28 + slam * 0.12);
    } else if (p.action === 'trick') {
      const u = actionProgress(p);
      targetYaw = p.facing * (0.60 + Math.sin(u * Math.PI * 2) * 0.26);
    } else if (p.action === 'stumble') {
      const u = clamp01(1 - p.stumbleTimer / 1.25);
      targetYaw = p.facing * (0.48 - Math.sin(u * Math.PI) * 0.34);
    } else if (isDefGuard) {
      targetYaw = p.facing * 0.48;
    } else if (spd > 0.45 && !isActionAir) {
      const moveYaw = Math.atan2(p.vx, Math.max(0.35, Math.abs(p.vx) * 0.65 + p.vz * 0.35));
      targetYaw = clamp(moveYaw, -1.14, 1.14);
      if (Math.abs(p.vx) < 0.25) targetYaw = p.facing * 0.64;
    } else {
      targetYaw = p.facing * 0.48;
    }

    const turnAlpha = 1 - Math.exp(-dt * (isActionAir ? 16 : 12));
    inst.facingYaw = lerpAngle(inst.facingYaw, targetYaw, turnAlpha);

    // 2. Advance invisible Mixamo mocap driver with continuous velocity-matched weights!
    let wIdle = 0;
    let wWalk = 0;
    let wRun = 0;
    if (isActionAir || p.action === 'stumble' || p.action === 'gbPose' || p.action === 'celebrate') {
      wIdle = 1;
    } else if (isDefGuard) {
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
    inst.actIdle.setEffectiveTimeScale(1.0);
    inst.actWalk.setEffectiveTimeScale(clamp(spd / 1.55, 0.65, 2.1));
    inst.actRun.setEffectiveTimeScale(clamp(spd / 3.95, 0.75, 1.85));

    inst.driverRoot.position.set(0, 0, 0);
    inst.driverRoot.rotation.set(0, 0, 0);
    inst.mixer.update(dt);
    inst.driverRoot.updateMatrixWorld(true);

    // 3. Reset CC0 human athlete to bind pose, apply distinct archetype scale & yaw, and retarget live Mixamo motion!
    for (let i = 0; i < inst.boneList.length; i++) {
      inst.boneList[i].quaternion.copy(inst.restQuats[i]);
    }
    inst.root.position.set(0, 0, 0);
    inst.root.rotation.set(0, inst.facingYaw, 0);
    inst.root.scale.set(inst.profile.sxz, inst.profile.sy, inst.profile.sxz);
    inst.root.updateMatrixWorld(true);

    // Retarget torso + both legs + both arms cleanly from Mixamo human mocap!
    this.retargetLimb(inst, 'mixamorigHips', 'mixamorigSpine2', 'spine_01', 'spine_03', 0.55);
    this.retargetLimb(inst, 'mixamorigLeftUpLeg', 'mixamorigLeftLeg', 'thigh_l', 'calf_l', 1.0);
    this.retargetLimb(inst, 'mixamorigLeftLeg', 'mixamorigLeftFoot', 'calf_l', 'foot_l', 1.0);
    this.retargetLimb(inst, 'mixamorigRightUpLeg', 'mixamorigRightLeg', 'thigh_r', 'calf_r', 1.0);
    this.retargetLimb(inst, 'mixamorigRightLeg', 'mixamorigRightFoot', 'calf_r', 'foot_r', 1.0);
    this.retargetLimb(inst, 'mixamorigLeftArm', 'mixamorigLeftForeArm', 'upperarm_l', 'lowerarm_l', 0.92);
    this.retargetLimb(inst, 'mixamorigLeftForeArm', 'mixamorigLeftHand', 'lowerarm_l', 'hand_l', 0.92);
    this.retargetLimb(inst, 'mixamorigRightArm', 'mixamorigRightForeArm', 'upperarm_r', 'lowerarm_r', 0.92);
    this.retargetLimb(inst, 'mixamorigRightForeArm', 'mixamorigRightHand', 'lowerarm_r', 'hand_r', 0.92);

    // Natural relaxed finger grip (NEVER splayed A-pose jazz hands!)
    for (const side of ['l', 'r']) {
      for (const f of ['index', 'middle', 'ring', 'pinky']) {
        for (const seg of ['01', '02', '03']) {
          const fb = inst.bones[`${f}_${seg}_${side}`];
          if (fb) fb.rotation.x += 0.44;
        }
      }
    }

    inst.dribblePhase += dt * (p.hasBall ? 6.8 + spd * 1.15 : 4.5);
    const bounce = Math.sin(time * 3.8 + p.index * 1.5);
    const dribPump = Math.sin(inst.dribblePhase);
    let liftY = 0;

    // 4. Natural NBA basketball action layer on top of real human anatomy!
    if (p.action === 'dunk' || p.action === 'oopCatch') {
      const u = p.dunkScored ? Math.max(0.76, actionProgress(p)) : actionProgress(p);
      const gather = ss(0.0, 0.14, u) * (1 - ss(0.14, 0.26, u));
      const soar = ss(0.14, 0.36, u) * (1 - ss(0.84, 1.0, u));
      const cock = ss(0.16, 0.42, u) * (1 - ss(0.46, 0.62, u));
      const slam = ss(0.46, 0.66, u) * (1 - ss(0.88, 1.0, u));
      const land = ss(0.84, 1.0, u);
      const apex = ss(0.42, 0.54, u) * (1 - ss(0.56, 0.70, u));
      const thrust = ss(0.56, 0.72, u) * (1 - ss(0.86, 1.0, u));

      this.addRot(inst, 'spine_01', 0.15 * gather - 0.14 * cock + 0.14 * slam, -0.16 * cock + 0.10 * slam, 0);
      this.addRot(inst, 'spine_02', -0.08 * cock + 0.08 * slam, 0, 0);

      // Explosive Jordan takeoff leg split
      this.aimBone(inst, 'thigh_r', 'calf_r', -0.14, lerp(-0.92, 0.12, soar) + 0.20 * gather, lerp(0.15, 0.94, soar) + 0.50 * gather, 0.94);
      this.aimBone(inst, 'calf_r', 'foot_r', -0.10, -0.82, lerp(-0.15, -0.58, soar), 0.94);
      this.aimBone(inst, 'thigh_l', 'calf_l', 0.14, lerp(-0.92, -0.68, soar), lerp(0.12, -0.72, soar) + 0.50 * gather, 0.94);
      this.aimBone(inst, 'calf_l', 'foot_l', 0.10, lerp(-0.96, -0.55, soar), lerp(-0.15, -0.82, soar), 0.94);

      // 4-stage overhead tomahawk arc (cock-back -> towering apex -> full-length forward rim slam!)
      const rUpX = -0.26 - 0.14 * cock - 0.18 * apex - 0.24 * thrust;
      const rUpY = lerp(-0.68, 0.96, cock) * (1 - apex - thrust) + 1.45 * apex + 0.45 * thrust - 0.80 * land;
      const rUpZ = lerp(0.42, -0.55, cock) * (1 - apex - thrust) + 0.18 * apex + 1.05 * thrust + 0.18 * land;
      const rFoX = -0.14 - 0.12 * apex - 0.22 * thrust;
      const rFoY = lerp(0.18, 0.88, cock) * (1 - apex - thrust) + 1.35 * apex + 0.22 * thrust - 0.62 * land;
      const rFoZ = lerp(0.72, -0.68, cock) * (1 - apex - thrust) + 0.32 * apex + 1.15 * thrust + 0.35 * land;
      this.aimBone(inst, 'upperarm_r', 'lowerarm_r', rUpX, rUpY, rUpZ, 0.95);
      this.aimBone(inst, 'lowerarm_r', 'hand_r', rFoX, rFoY, rFoZ, 0.95);

      // Natural tucked balance off-arm
      const lUpX = lerp(0.24, 0.44, soar);
      const lUpY = lerp(-0.88, -0.74, soar);
      const lUpZ = lerp(0.22, -0.26, soar);
      const lFoX = lerp(0.05, 0.32, soar);
      const lFoY = lerp(-0.62, -0.45, soar);
      const lFoZ = lerp(0.38, 0.22, soar);
      this.aimBone(inst, 'upperarm_l', 'lowerarm_l', lUpX, lUpY, lUpZ, 0.88);
      this.aimBone(inst, 'lowerarm_l', 'hand_l', lFoX, lFoY, lFoZ, 0.88);
      liftY = soar * 0.15;
    } else if (p.action === 'gather' || p.action === 'pumpFake' || p.action === 'shoot') {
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
      this.addRot(inst, 'spine_01', 0.16 * dip - 0.08 * rise, 0.06, 0);
      this.aimBone(inst, 'thigh_l', 'calf_l', 0.16, lerp(-0.94, -0.58, dip), lerp(0.14, 0.68, dip) + 0.12 * rise, 0.86);
      this.aimBone(inst, 'calf_l', 'foot_l', 0.08, -0.96, lerp(-0.10, -0.42, dip) - 0.16 * rise, 0.86);
      this.aimBone(inst, 'thigh_r', 'calf_r', -0.16, lerp(-0.94, -0.58, dip), lerp(0.16, 0.70, dip) + 0.16 * rise, 0.86);
      this.aimBone(inst, 'calf_r', 'foot_r', -0.08, -0.96, lerp(-0.10, -0.42, dip) - 0.12 * rise, 0.86);

      const rUpY = lerp(-0.62, 0.68, rise) + 0.36 * rel;
      const rUpZ = lerp(0.48, 0.68, rise) - 0.12 * rel;
      const rFoY = lerp(0.20, 0.96, rise) + 0.14 * rel;
      const rFoZ = lerp(0.76, 0.24, rise) + 0.42 * rel;
      this.aimBone(inst, 'upperarm_r', 'lowerarm_r', -0.22, rUpY, rUpZ, 0.92);
      this.aimBone(inst, 'lowerarm_r', 'hand_r', -0.08, rFoY, rFoZ, 0.92);
      this.aimBone(inst, 'upperarm_l', 'lowerarm_l', lerp(0.28, 0.22, rise), lerp(-0.68, 0.38, rise), lerp(0.45, 0.80, rise), 0.86);
      this.aimBone(inst, 'lowerarm_l', 'hand_l', lerp(-0.18, -0.26, rise), lerp(0.18, 0.78, rise), lerp(0.76, 0.46, rise), 0.86);
      liftY = rise * 0.12;
    } else if (p.action === 'block') {
      const u = actionProgress(p);
      const load = ss(0.0, 0.16, u) * (1 - ss(0.16, 0.30, u));
      const air = ss(0.16, 0.42, u) * (1 - ss(0.76, 0.98, u));
      const swat = ss(0.40, 0.62, u) * (1 - ss(0.78, 0.98, u));
      this.addRot(inst, 'spine_01', 0.18 * load - 0.12 * air, -0.10 * air, 0);
      this.aimBone(inst, 'thigh_l', 'calf_l', 0.18, lerp(-0.92, -0.56, load) - 0.04 * air, lerp(0.12, 0.68, load) - 0.18 * air, 0.86);
      this.aimBone(inst, 'calf_l', 'foot_l', 0.08, -0.94, lerp(-0.12, -0.44, load) - 0.24 * air, 0.86);
      this.aimBone(inst, 'thigh_r', 'calf_r', -0.18, lerp(-0.92, -0.56, load) + 0.08 * air, lerp(0.14, 0.68, load) + 0.24 * air, 0.86);
      this.aimBone(inst, 'calf_r', 'foot_r', -0.08, -0.94, lerp(-0.12, -0.44, load) - 0.32 * air, 0.86);

      this.aimBone(inst, 'upperarm_r', 'lowerarm_r', lerp(-0.26, -0.14, air), lerp(-0.84, 0.98, air), lerp(0.18, 0.22 + 0.36 * swat, air), 0.92);
      this.aimBone(inst, 'lowerarm_r', 'hand_r', lerp(-0.14, -0.08, air), lerp(-0.35, 0.98 - 0.22 * swat, air), lerp(0.45, 0.22 + 0.44 * swat, air), 0.92);
      this.aimBone(inst, 'upperarm_l', 'lowerarm_l', 0.38, -0.78, -0.12, 0.78);
      this.aimBone(inst, 'lowerarm_l', 'hand_l', 0.24, -0.40, 0.36, 0.78);
      liftY = air * 0.14;
    } else if (p.action === 'steal' || p.action === 'shove') {
      const u = actionProgress(p);
      const lunge = Math.sin(u * Math.PI);
      const isShove = p.action === 'shove';
      this.addRot(inst, 'spine_01', (isShove ? 0.24 : 0.20) * lunge, (isShove ? 0.12 : -0.16) * lunge, 0);
      if (isShove) {
        this.aimBone(inst, 'upperarm_r', 'lowerarm_r', -0.36, -0.58, 0.65 * lunge + 0.2, 0.85);
        this.aimBone(inst, 'lowerarm_r', 'hand_r', -0.12, 0.12, 0.95, 0.85);
        this.aimBone(inst, 'upperarm_l', 'lowerarm_l', 0.36, -0.58, 0.65 * lunge + 0.2, 0.85);
        this.aimBone(inst, 'lowerarm_l', 'hand_l', 0.12, 0.12, 0.95, 0.85);
      } else {
        this.aimBone(inst, 'upperarm_r', 'lowerarm_r', -0.26, -0.72, 0.64 * lunge + 0.1, 0.86);
        this.aimBone(inst, 'lowerarm_r', 'hand_r', 0.12 * lunge, -0.45, 0.86, 0.86);
        this.aimBone(inst, 'upperarm_l', 'lowerarm_l', 0.36, -0.84, -0.16 * lunge, 0.72);
        this.aimBone(inst, 'lowerarm_l', 'hand_l', 0.22, -0.52, 0.28, 0.72);
      }
    } else if (p.action === 'trick' || p.action === 'pass' || p.action === 'inbound') {
      const u = actionProgress(p);
      const wave = Math.sin(u * Math.PI * 2);
      const dip = Math.sin(u * Math.PI);
      this.addRot(inst, 'spine_01', 0.16 * dip, -wave * 0.18, -wave * 0.08);
      this.aimBone(inst, 'thigh_l', 'calf_l', 0.22, -0.78, 0.40 * dip + 0.14, 0.45);
      this.aimBone(inst, 'thigh_r', 'calf_r', -0.22, -0.78, 0.40 * dip + 0.14, 0.45);
      this.aimBone(inst, 'upperarm_r', 'lowerarm_r', -0.26, -0.90, 0.22, 0.86);
      this.aimBone(inst, 'lowerarm_r', 'hand_r', 0.20 + wave * 0.46, -0.54 - dip * 0.14, 0.56, 0.88);
      this.aimBone(inst, 'upperarm_l', 'lowerarm_l', 0.34, -0.86, 0.14, 0.68);
      this.aimBone(inst, 'lowerarm_l', 'hand_l', -0.10 + wave * 0.18, -0.50, 0.46, 0.68);
    } else if (p.action === 'stumble') {
      const u = clamp01(1 - p.stumbleTimer / 1.25);
      const stag = Math.sin(u * Math.PI);
      const wob = Math.sin(u * Math.PI * 3);
      this.addRot(inst, 'spine_01', -0.22 * stag, wob * 0.16, stag * 0.12);
      this.aimBone(inst, 'upperarm_r', 'lowerarm_r', -0.56, -0.52 + wob * 0.18, 0.32, 0.78);
      this.aimBone(inst, 'lowerarm_r', 'hand_r', -0.28, 0.28 + wob * 0.22, 0.52, 0.78);
      this.aimBone(inst, 'upperarm_l', 'lowerarm_l', 0.56, -0.52 - wob * 0.18, 0.32, 0.78);
      this.aimBone(inst, 'lowerarm_l', 'hand_l', 0.28, 0.24 - wob * 0.22, 0.52, 0.78);
    } else if (p.action === 'gbPose' || p.action === 'celebrate') {
      const pump = Math.sin(time * 10);
      this.addRot(inst, 'spine_01', -0.08, 0, 0);
      this.aimBone(inst, 'upperarm_r', 'lowerarm_r', -0.45, 0.65 + pump * 0.18, 0.30, 0.88);
      this.aimBone(inst, 'lowerarm_r', 'hand_r', -0.15, 0.92, 0.24, 0.88);
      this.aimBone(inst, 'upperarm_l', 'lowerarm_l', 0.42, -0.78, 0.10, 0.75);
      this.aimBone(inst, 'lowerarm_l', 'hand_l', 0.22, -0.25, 0.45, 0.75);
    } else if (isDefGuard) {
      // NATURAL LOW ATHLETIC NBA DEFENSE (ZERO zombie/cactus arms!)
      const step = Math.sin(time * (4.5 + spd * 1.2) + p.index);
      const pump = Math.cos(time * (4.5 + spd * 1.2) + p.index);
      this.addRot(inst, 'spine_01', 0.16, step * 0.06, 0);
      this.aimBone(inst, 'thigh_l', 'calf_l', 0.24, -0.78, 0.36 + step * 0.18, 0.45);
      this.aimBone(inst, 'calf_l', 'foot_l', 0.14, -0.94, -0.24, 0.42);
      this.aimBone(inst, 'thigh_r', 'calf_r', -0.24, -0.78, 0.36 - step * 0.18, 0.45);
      this.aimBone(inst, 'calf_r', 'foot_r', -0.14, -0.94, -0.24, 0.42);
      this.aimBone(inst, 'upperarm_r', 'lowerarm_r', -0.38, -0.88, 0.08 - step * 0.15, 0.58);
      this.aimBone(inst, 'lowerarm_r', 'hand_r', -0.30, -0.42 + pump * 0.16, 0.44, 0.62);
      this.aimBone(inst, 'upperarm_l', 'lowerarm_l', 0.38, -0.88, 0.08 + step * 0.15, 0.58);
      this.aimBone(inst, 'lowerarm_l', 'hand_l', 0.30, -0.42 - pump * 0.16, 0.44, 0.62);
    } else if (p.hasBall) {
      // NATURAL BALL-HANDLER: free swinging left off-arm + crisp rhythmic right-hand dribble!
      if (spd < 0.45) {
        this.addRot(inst, 'spine_01', 0.06 + bounce * 0.02, 0, 0);
      } else {
        this.addRot(inst, 'spine_01', 0.06, -0.03, 0);
      }
      this.aimBone(inst, 'upperarm_r', 'lowerarm_r', -0.25, -0.92, 0.18, 0.80);
      this.aimBone(inst, 'lowerarm_r', 'hand_r', -0.16, -0.62 + dribPump * 0.42, 0.54, 0.86);
    } else if (spd < 0.45) {
      // Confident relaxed athletic ready stance (arms naturally down at sides!)
      this.addRot(inst, 'spine_01', 0.04 + bounce * 0.02, 0, 0);
      this.aimBone(inst, 'upperarm_l', 'lowerarm_l', 0.24, -0.95, 0.04, 0.45);
      this.aimBone(inst, 'lowerarm_l', 'hand_l', 0.10, -0.84, 0.24, 0.45);
      this.aimBone(inst, 'upperarm_r', 'lowerarm_r', -0.24, -0.95, 0.04, 0.45);
      this.aimBone(inst, 'lowerarm_r', 'hand_r', -0.10, -0.84, 0.24, 0.45);
    }

    // 5. Silky-smooth frame-to-frame per-bone quaternion slerp!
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

    // 6. Project exact live 3D hand, head, and neck anchors!
    const handBone = inst.bones['hand_r'];
    const headBone = inst.bones['head'];
    const neckBone = inst.bones['neck_01'];

    let handNorm: [number, number] = [0.58, 0.52];
    let headNorm: [number, number] = [0.5, 0.22];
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
