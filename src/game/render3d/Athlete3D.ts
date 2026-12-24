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
  shortsBag: number;
  /** 0 = bare arms, 1 = right full sleeve, -1 = left full sleeve, 2 = right shooter elbow sleeve */
  armSleeve: number;
  /** 0 = bare knees, 1 = single knee sleeve, 2 = full 3/4 tights */
  legGear: number;
  /** 0 = none, 1 = forearm bands, 2 = dual bicep bands */
  bicepBands: number;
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
    sxz: 0.95,
    upperBulk: 0.92,
    armBulk: 0.88,
    shortsBag: 1.05,
    armSleeve: 1,
    legGear: 0,
    bicepBands: 0,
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
    armBulk: 0.92,
    shortsBag: 1.12,
    armSleeve: 0,
    legGear: 1,
    bicepBands: 1,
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
    sxz: 1.12,
    upperBulk: 1.32,
    armBulk: 1.38,
    shortsBag: 1.22,
    armSleeve: 0,
    legGear: 2,
    bicepBands: 2,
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
    upperBulk: 0.94,
    armBulk: 0.88,
    shortsBag: 1.06,
    armSleeve: -1,
    legGear: 0,
    bicepBands: 0,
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
    upperBulk: 1.08,
    armBulk: 1.04,
    shortsBag: 1.1,
    armSleeve: 2,
    legGear: 1,
    bicepBands: 0,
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
    sxz: 1.14,
    upperBulk: 1.38,
    armBulk: 1.44,
    shortsBag: 1.24,
    armSleeve: 0,
    legGear: 2,
    bicepBands: 2,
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
  dstTposeWorldQ: Record<string, THREE.Quaternion>;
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
    camera?: THREE.Camera,
  ) => void;
}

function hexToVec3(hex: string): THREE.Vector3 {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
}

/** High-res stitched front & back jersey graphic decal texture */
function makeJerseyDecalTex(
  numStr: string,
  topWord: string,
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

  g.font = '900 62px Impact, "Arial Black", sans-serif';
  g.strokeStyle = outlineHex;
  g.lineWidth = 14;
  g.strokeText(topWord, 256, 118);
  g.fillStyle = wordHex;
  g.fillText(topWord, 256, 118);

  g.font = '900 245px Impact, "Arial Black", sans-serif';
  g.strokeStyle = outlineHex;
  g.lineWidth = 32;
  g.strokeText(numStr, 256, 318);
  g.strokeStyle = wordHex;
  g.lineWidth = 10;
  g.strokeText(numStr, 256, 318);
  g.fillStyle = fgHex;
  g.fillText(numStr, 256, 318);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/**
 * Shared Blender-topology vertex sculpt applied to athlete.glb:
 * - Natural athletic NBA shoulders/chest/traps + straight untucked jersey hang
 * - Wide A-line baggy basketball shorts flare + rear glute-crease bridge (zero tight spandex!)
 * - Sleek rounded high-top sneaker toe-box smoothing (zero bare-toe lines, zero blocky boxes!)
 * - Clean chin/jaw clip at yn = 0.868 so the illustrated NBA Jam portrait sits cleanly on the neck
 */
function getCohesiveSculptGLSL(extraExtrude: number): string {
  return `
      vBindPos = position;
      float yn = (position.y - uMinY) / uHeight;
      float ax = abs(position.x);

      if (yn > 0.868) {
        transformed = vec3(0.0, uMinY + uHeight * 0.855, 0.0);
      } else {
        float upperBody = smoothstep(0.56, 0.74, yn) * (1.0 - smoothstep(0.83, 0.87, yn));
        float chestDepth = smoothstep(0.60, 0.76, yn) * (1.0 - smoothstep(0.83, 0.86, yn)) * (1.0 - smoothstep(0.16, 0.24, ax));
        transformed.x *= 1.0 + upperBody * (0.14 * uUpperBulk);
        transformed.z *= 1.0 + chestDepth * (0.15 * uUpperBulk);

        // Straight untucked athletic jersey hang around waist (eliminates hourglass cling)
        float waistDrape = exp(-pow((yn - 0.560) / 0.115, 2.0)) * (1.0 - smoothstep(0.165, 0.24, ax));
        transformed.x *= 1.0 + waistDrape * (0.21 * uUpperBulk);
        transformed.z *= 1.0 + waistDrape * (0.16 * uUpperBulk);

        // Bridge & smooth rear seat crease so shorts drape loosely over the back
        float shortsZone = smoothstep(0.54, 0.49, yn) * smoothstep(0.290, 0.320, yn) * (1.0 - smoothstep(0.18, 0.25, ax));
        float rearCrease = exp(-pow(position.x / 0.078, 2.0)) * smoothstep(0.02, -0.05, position.z) * shortsZone;
        transformed.z -= rearCrease * 0.048;

        // Athletic sculpted delts & arms
        float armZone = smoothstep(0.18, 0.25, ax) * (1.0 - smoothstep(0.45, 0.52, ax)) * smoothstep(0.50, 0.70, yn);
        float deltZone = smoothstep(0.16, 0.24, ax) * (1.0 - smoothstep(0.30, 0.36, ax)) * smoothstep(0.71, 0.80, yn);

        // Truly baggy A-line NBA basketball shorts drape (widens smoothly toward knee hem)
        float hemRamp = mix(0.45, 1.0, smoothstep(0.51, 0.305, yn));
        float shortsDrape = shortsZone * hemRamp;
        if (shortsDrape > 0.01) {
          float legCx = sign(position.x) * 0.092;
          vec2 rad = vec2(transformed.x - legCx, transformed.z);
          float rLen = length(rad);
          if (rLen > 0.005) {
            vec2 rDir = rad / rLen;
            float innerGuard = mix(0.65, 1.0, smoothstep(0.02, 0.09, ax));
            float bagAmt = shortsDrape * (0.036 * uShortsBag) * innerGuard;
            transformed.x += rDir.x * bagAmt;
            transformed.z += rDir.y * bagAmt;
          }
        }
        float ang = atan(position.z, position.x);
        float clothPleats = (sin(ang * 7.0) * 0.0045 + cos(ang * 4.0) * 0.0025) * shortsDrape;

        // Sleek anatomical retro high-top sneaker sculpt (rounded toe-box, flat outsole)
        float shoeZone = 1.0 - smoothstep(0.058, 0.084, yn);
        if (shoeZone > 0.02) {
          transformed.z *= 1.0 + shoeZone * 0.14;
          float toeBox = smoothstep(0.035, 0.105, position.z) * (1.0 - smoothstep(0.032, 0.058, yn));
          float footCx = sign(position.x) * 0.098;
          vec3 toeCenter = vec3(footCx, uMinY + uHeight * 0.020, 0.068);
          vec3 toVert = transformed - toeCenter;
          vec3 shellTarget = toeCenter + normalize(toVert) * vec3(0.056, 0.036, 0.115);
          transformed = mix(transformed, shellTarget, toeBox * 0.72);
          float soleFlat = 1.0 - smoothstep(0.006, 0.018, yn);
          transformed.y = mix(transformed.y, uMinY + 0.002, soleFlat * 0.65);
        }

        // Subtle untucked jersey cloth loft
        float jerseyLoft = smoothstep(0.515, 0.545, yn) * (1.0 - smoothstep(0.835, 0.865, yn)) * (1.0 - smoothstep(0.155, 0.195, ax));

        transformed += normalize(objectNormal) * (
          jerseyLoft * 0.011 +
          deltZone * (0.012 * uArmBulk) +
          armZone * (0.010 * uArmBulk) +
          clothPleats +
          shoeZone * 0.012 +
          ${extraExtrude.toFixed(4)}
        );
      }
  `;
}

/**
 * Cohesive NBA Jam: On Fire Edition Painterly 3D Athlete Material:
 * - Real Three.js MeshStandardMaterial PBR lighting & PCF soft shadows on the 3D court
 * - High-neck wide-strap NBA jersey sculpted directly on Blender shoulder topology
 * - Seamless baggy shorts, continuous side stripes, micro-mesh weave, crew socks & rounded sneakers
 * - Warm satin skin + matte cloth roughness matching jam_heads.webp portraits seamlessly
 */
function createCohesiveAthleteMaterial(
  p: Athlete3DArchetype,
  minY: number,
  height: number,
): THREE.MeshStandardMaterial {
  const uniforms = {
    uSkin: { value: hexToVec3(p.skin) },
    uJersey: { value: hexToVec3(p.jersey) },
    uTrim: { value: hexToVec3(p.trim) },
    uShorts: { value: hexToVec3(p.shorts) },
    uShortsStripe: { value: hexToVec3(p.shortsStripe) },
    uShoe: { value: hexToVec3(p.shoe) },
    uShoeAcc: { value: hexToVec3(p.shoeAcc) },
    uFrontTex: {
      value: makeJerseyDecalTex(
        p.num,
        p.word,
        p.team === 0 ? '#f5b52e' : '#d92232',
        '#0d0e14',
        p.team === 0 ? '#fff6dc' : '#181c28',
      ),
    },
    uBackTex: {
      value: makeJerseyDecalTex(
        p.num,
        p.name,
        p.team === 0 ? '#f5b52e' : '#d92232',
        '#0d0e14',
        p.team === 0 ? '#fff6dc' : '#181c28',
      ),
    },
    uMinY: { value: minY },
    uHeight: { value: height },
    uUpperBulk: { value: p.upperBulk },
    uArmBulk: { value: p.armBulk },
    uShortsBag: { value: p.shortsBag },
    uArmSleeve: { value: p.armSleeve },
    uLegGear: { value: p.legGear },
    uBicepBands: { value: p.bicepBands },
  };

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.04,
  });

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBindPos;
varying vec3 vObjNormal;
uniform float uMinY;
uniform float uHeight;
uniform float uUpperBulk;
uniform float uArmBulk;
uniform float uShortsBag;
`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vObjNormal = normalize(normal);
        ${getCohesiveSculptGLSL(0.0)}`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBindPos;
varying vec3 vObjNormal;
uniform vec3 uSkin; uniform vec3 uJersey; uniform vec3 uTrim;
uniform vec3 uShorts; uniform vec3 uShortsStripe; uniform vec3 uShoe; uniform vec3 uShoeAcc;
uniform sampler2D uFrontTex; uniform sampler2D uBackTex;
uniform float uMinY; uniform float uHeight;
uniform float uArmSleeve; uniform float uLegGear; uniform float uBicepBands;
`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float yn = (vBindPos.y - uMinY) / uHeight;
        if (yn > 0.866) discard;
        float ax = abs(vBindPos.x);
        float bz = vBindPos.z;
        vec3 baseCol = uSkin;
        float isCloth = 0.0;
        float foldShade = 1.0;

        float meshDot = 0.96 + 0.04 * sin(vBindPos.x * 240.0) * sin(vBindPos.y * 240.0);

        if (yn < 0.084) {
          // Retro high-top basketball sneakers
          isCloth = 1.0;
          baseCol = uShoe;
          if (yn < 0.020) baseCol = vec3(0.94, 0.92, 0.88);
          else if (yn < 0.032) baseCol = uShoeAcc;
          else if (yn > 0.062 && yn < 0.080) baseCol = uShoeAcc;
          else if (bz > 0.02 && yn > 0.032 && yn < 0.064 && ax < 0.145) {
            float lace = step(0.46, fract(yn * 110.0));
            baseCol = mix(uShoe, vec3(0.96, 0.94, 0.90), lace * 0.85);
          }
          if (yn > 0.034 && yn < 0.058 && bz > -0.02 && bz < 0.06 && ax > 0.12) {
            baseCol = mix(baseCol, uShoeAcc, 0.85);
          }
        } else if (yn < 0.152) {
          // Ribbed athletic NBA crew socks with double team stripes
          isCloth = 1.0;
          baseCol = vec3(0.94, 0.92, 0.88);
          if ((yn > 0.126 && yn < 0.136) || (yn > 0.108 && yn < 0.116)) baseCol = uTrim;
        } else if (yn < 0.302) {
          // Lower legs / knees + compression tights or single knee sleeve
          if (uLegGear > 1.5 && yn > 0.162) {
            isCloth = 1.0;
            baseCol = vec3(0.07, 0.08, 0.11);
            if (yn < 0.174) baseCol = uTrim;
          } else if (uLegGear > 0.5 && uLegGear < 1.5 && vBindPos.x > 0.01 && yn > 0.215) {
            isCloth = 1.0;
            baseCol = vec3(0.08, 0.09, 0.13);
            if (yn < 0.226) baseCol = uTrim;
          }
          float hemShadow = smoothstep(0.275, 0.302, yn);
          foldShade *= mix(1.0, 0.68, hemShadow);
        } else if (yn < 0.530) {
          // Baggy NBA basketball shorts with side panels & bottom hem trim
          isCloth = 1.0;
          baseCol = uShorts * meshDot;
          float ang = atan(bz, vBindPos.x);
          foldShade *= 0.93 + 0.07 * sin(ang * 7.0);
          if (yn < 0.315) baseCol = uTrim;
          else if (yn < 0.323) baseCol = vec3(0.96, 0.95, 0.92);
          else if (yn > 0.514) baseCol = uJersey;
          else if (ax > 0.140 && abs(bz) < 0.044) {
            baseCol = uShortsStripe;
            if (abs(bz) > 0.034) baseCol = vec3(0.96, 0.95, 0.92);
          }
        } else if (yn < 0.862 && ax < 0.192) {
          // High-neck wide-strap NBA jersey directly on Blender shoulder/trap topology
          float frontNeck = length(vec2(vBindPos.x * 1.35, (yn - 0.862) * 1.45));
          float backNeck  = length(vec2(vBindPos.x * 1.35, (yn - 0.872) * 1.75));
          float armCut = smoothstep(0.162, 0.190, ax) * smoothstep(0.715, 0.785, yn);

          bool inFrontNeck = (bz > -0.01) && (frontNeck < 0.088);
          bool inFrontCollar = (bz > -0.02) && (frontNeck >= 0.088 && frontNeck < 0.106);
          bool inBackNeck = (bz <= -0.01) && (backNeck < 0.084);
          bool inBackCollar = (bz <= -0.02) && (backNeck >= 0.084 && backNeck < 0.100);
          bool inArmhole = (armCut > 0.52 && ax > 0.168);
          bool inArmTrim = (armCut > 0.30 && armCut <= 0.52 && ax > 0.158 && yn > 0.725 && yn < 0.855);

          if (inFrontNeck || inBackNeck || inArmhole) {
            baseCol = uSkin;
          } else {
            isCloth = 1.0;
            baseCol = uJersey * meshDot;
            foldShade *= 0.95 + 0.05 * sin(vBindPos.x * 48.0);

            if (inFrontCollar || inBackCollar || inArmTrim) {
              baseCol = uTrim;
            } else if (yn < 0.542) {
              baseCol = uTrim;
            } else if (ax > 0.102 && yn < 0.725 && abs(bz) < 0.036) {
              baseCol = uTrim;
              if (abs(bz) > 0.028) baseCol = vec3(0.96, 0.95, 0.92);
            }

            if (yn > 0.615 && yn < 0.795 && ax < 0.132) {
              if (bz > 0.02) {
                vec2 nuv = vec2((vBindPos.x / 0.264) + 0.5, (yn - 0.615) / 0.180);
                vec4 ns = texture2D(uFrontTex, nuv);
                baseCol = mix(baseCol, ns.rgb, ns.a);
              } else if (bz < -0.02) {
                vec2 nuv = vec2((-vBindPos.x / 0.264) + 0.5, (yn - 0.615) / 0.180);
                vec4 ns = texture2D(uBackTex, nuv);
                baseCol = mix(baseCol, ns.rgb, ns.a);
              }
            }
          }
        } else {
          // Bare arms + distinct shooter sleeves, elbow sleeves & bicep/forearm bands
          if (uArmSleeve > 0.5 && uArmSleeve < 1.5 && vBindPos.x < -0.22 && vBindPos.x > -0.45) {
            isCloth = 1.0;
            baseCol = vec3(0.06, 0.07, 0.10);
            if (vBindPos.x > -0.238 || vBindPos.x < -0.435) baseCol = uTrim;
          } else if (uArmSleeve < -0.5 && vBindPos.x > 0.22 && vBindPos.x < 0.45) {
            isCloth = 1.0;
            baseCol = vec3(0.93, 0.91, 0.87);
            if (vBindPos.x < 0.238 || vBindPos.x > 0.435) baseCol = uTrim;
          } else if (uArmSleeve > 1.5 && vBindPos.x < -0.27 && vBindPos.x > -0.39) {
            isCloth = 1.0;
            baseCol = uTrim;
            if (vBindPos.x > -0.285 || vBindPos.x < -0.375) baseCol = vec3(0.95, 0.94, 0.91);
          }
          if (uBicepBands > 1.5 && ax > 0.255 && ax < 0.295) {
            isCloth = 1.0;
            baseCol = uTrim;
          } else if (uBicepBands > 0.5 && uBicepBands < 1.5 && ax > 0.375 && ax < 0.415) {
            isCloth = 1.0;
            baseCol = uTrim;
          }
        }

        if (isCloth < 0.5) {
          float muscleContour = 0.94 + 0.08 * clamp(vObjNormal.y, -0.5, 1.0);
          foldShade *= muscleContour;
        }

        diffuseColor.rgb *= baseCol * foldShade;
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.52, 0.78, isCloth);
        `,
      );
  };
  return mat;
}

/** Crisp thin stylized NBA Jam comic ink rim outline sharing the exact same vertex sculpt */
function createSubtleOutlineMaterial(
  p: Athlete3DArchetype,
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
    color: 0x121018,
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
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${getCohesiveSculptGLSL(0.0048)}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBindPos;\nuniform float uMinY;\nuniform float uHeight;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (((vBindPos.y - uMinY) / uHeight) > 0.864) discard;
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
const _toCam = new THREE.Vector3();
const _calV0 = new THREE.Vector3();
const _calV1 = new THREE.Vector3();
const _calCur = new THREE.Vector3();
const _calDes = new THREE.Vector3();
const _calQ0 = new THREE.Quaternion();
const _calQ1 = new THREE.Quaternion();
const _calQP = new THREE.Quaternion();

const CMU_DST_BONES = [
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'head',
  'thigh_l',
  'calf_l',
  'foot_l',
  'thigh_r',
  'calf_r',
  'foot_r',
  'upperarm_l',
  'lowerarm_l',
  'hand_l',
  'upperarm_r',
  'lowerarm_r',
  'hand_r',
];

function aimCalibrateAxis(
  root: THREE.Object3D,
  bone: THREE.Bone | undefined,
  child: THREE.Bone | undefined,
  targetWorldDir: THREE.Vector3,
): void {
  if (!bone || !child || !bone.parent) return;
  root.updateMatrixWorld(true);
  bone.getWorldPosition(_calV0);
  child.getWorldPosition(_calV1);
  _calCur.copy(_calV1).sub(_calV0).normalize();
  _calDes.copy(targetWorldDir).normalize();
  _calQ0.setFromUnitVectors(_calCur, _calDes);
  bone.parent.getWorldQuaternion(_calQP);
  bone.getWorldQuaternion(_calQ1);
  bone.quaternion.copy(_calQP).invert().multiply(_calQ0.multiply(_calQ1));
  bone.updateMatrixWorld(true);
}

/**
 * Calibrates athlete.glb's exact T-pose world quaternions matching CMU BVH's bind pose:
 * - Arms straight along +X (left) and -X (right)
 * - Legs in CMU's exact 20-degree inverted-V bind stance (sin 20 = 0.342, -cos 20 = -0.940)
 *   so knees never bow inward and sneakers sit flat on the hardwood!
 */
function calibrateAthleteCMUTPose(
  root: THREE.Object3D,
  bones: Record<string, THREE.Bone>,
  boneList: THREE.Bone[],
  restQuats: THREE.Quaternion[],
): Record<string, THREE.Quaternion> {
  for (let i = 0; i < boneList.length; i++) {
    boneList[i].quaternion.copy(restQuats[i]);
  }
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);

  aimCalibrateAxis(root, bones['upperarm_l'], bones['lowerarm_l'], new THREE.Vector3(1, 0, 0));
  aimCalibrateAxis(root, bones['lowerarm_l'], bones['hand_l'], new THREE.Vector3(1, 0, 0));
  aimCalibrateAxis(root, bones['upperarm_r'], bones['lowerarm_r'], new THREE.Vector3(-1, 0, 0));
  aimCalibrateAxis(root, bones['lowerarm_r'], bones['hand_r'], new THREE.Vector3(-1, 0, 0));
  aimCalibrateAxis(root, bones['thigh_l'], bones['calf_l'], new THREE.Vector3(0.342, -0.94, 0));
  aimCalibrateAxis(root, bones['calf_l'], bones['foot_l'], new THREE.Vector3(0.342, -0.94, 0));
  aimCalibrateAxis(root, bones['foot_l'], bones['ball_l'], new THREE.Vector3(0.08, -0.22, 0.97));
  aimCalibrateAxis(root, bones['thigh_r'], bones['calf_r'], new THREE.Vector3(-0.342, -0.94, 0));
  aimCalibrateAxis(root, bones['calf_r'], bones['foot_r'], new THREE.Vector3(-0.342, -0.94, 0));
  aimCalibrateAxis(root, bones['foot_r'], bones['ball_r'], new THREE.Vector3(-0.08, -0.22, 0.97));

  root.updateMatrixWorld(true);

  const dstTposeWorldQ: Record<string, THREE.Quaternion> = {};
  for (const dstName of CMU_DST_BONES) {
    const b = bones[dstName];
    if (b) {
      const q = new THREE.Quaternion();
      b.getWorldQuaternion(q);
      dstTposeWorldQ[dstName] = q;
    }
  }

  for (let i = 0; i < boneList.length; i++) {
    boneList[i].quaternion.copy(restQuats[i]);
  }
  root.updateMatrixWorld(true);
  return dstTposeWorldQ;
}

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
  const visibleMeshes: THREE.SkinnedMesh[] = [];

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
        sm.castShadow = true;
        sm.receiveShadow = true;
        sm.frustumCulled = false;
        visibleMeshes.push(sm);
      }
    }
  });

  const bodyMat = createCohesiveAthleteMaterial(profile, minY, height);
  const outlineMat = createSubtleOutlineMaterial(profile, minY, height);
  for (const sm of visibleMeshes) {
    sm.material = bodyMat;
    if (sm.parent) {
      const outMesh = new THREE.SkinnedMesh(sm.geometry, outlineMat);
      outMesh.bind(sm.skeleton, sm.bindMatrix);
      outMesh.frustumCulled = false;
      sm.parent.add(outMesh);
    }
  }

  const restQuats = boneList.map((b) => b.quaternion.clone());
  const dstTposeWorldQ = calibrateAthleteCMUTPose(root, bones, boneList, restQuats);

  // Expressive NBA Jam head sprite seated snugly onto 3D neck
  const headTexNormal = createHeadTexture(headImg, profile.headCol, false);
  const headTexRoar = createHeadTexture(headImg, profile.headCol, true);
  const headMat = new THREE.SpriteMaterial({
    map: headTexNormal,
    transparent: true,
    alphaTest: 0.06,
    depthTest: true,
    color: new THREE.Color(0xfdf5ec),
  });
  const headSprite = new THREE.Sprite(headMat);
  headSprite.scale.set(0.41, 0.41, 1);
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

  // Invisible Mixamo locomotion driver (for smooth off-ball idle/walk/run fallback)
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
    restQuats,
    prevQuats: boneList.map((b) => b.quaternion.clone()),
    dstTposeWorldQ,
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
    facingYaw: profile.team === 0 ? 0.65 : -0.65,
    speedSmooth: 0,
    setExpression(roar: boolean, bigHead: boolean, facingRight: boolean) {
      const tex = roar ? headTexRoar : headTexNormal;
      if (headMat.map !== tex) {
        headMat.map = tex;
        headMat.needsUpdate = true;
      }
      tex.repeat.x = facingRight ? 1 : -1;
      tex.offset.x = facingRight ? 0 : 1;
      const sz = bigHead ? 0.68 : 0.41;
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
      camera?: THREE.Camera,
    ) {
      const neck = bones['neck_01'];
      const head = bones['head'];
      if (neck && head) {
        neck.getWorldPosition(_pN);
        head.getWorldPosition(_pH);
        _pN.lerp(_pH, 0.36);
        // Subtle 6.5 cm depth offset toward camera prevents raised overhead shoulders from clipping the chin
        if (camera) {
          _toCam.subVectors(camera.position, _pN).normalize();
          _pN.addScaledVector(_toCam, 0.065);
        }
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
