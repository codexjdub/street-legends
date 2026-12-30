import * as THREE from 'three';
import {
  BALL_RADIUS,
  COURT_LENGTH,
  COURT_WIDTH,
  CourtId,
  HOOP_X,
  HoopVisualState,
  KEY_LENGTH,
  KEY_WIDTH,
  RIM_RADIUS,
  RIM_Y,
  THREE_PT_RADIUS,
} from '../types';

export interface Hoop3DInstance {
  group: THREE.Group;
  rimWorldPos: THREE.Vector3;
  updateFromState: (state: HoopVisualState, dt: number, isChain: boolean) => void;
  setGlassShattered: (shattered: boolean) => void;
}

interface VenueVisualConfig {
  bgHex: number;
  fogHex: number;
  fogDensity: number;
  backdropPath: string;
  backdropCropBottom: number;
  backdropCropHeight: number;
  backdropColor: number;
  backdropEmissive: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  rimColor: number;
  rimIntensity: number;
  fillColor: number;
  fillIntensity: number;
  courtRoughness: number;
  courtClearcoat: number;
  showLedFascia: boolean;
  showSpotBeams: boolean;
  isChainNet: boolean;
}

const VENUE_CONFIGS: Record<CourtId, VenueVisualConfig> = {
  arena: {
    bgHex: 0x090b14,
    fogHex: 0x090b14,
    fogDensity: 0.015,
    backdropPath: './assets/courts/arena.jpg',
    backdropCropBottom: 0.45,
    backdropCropHeight: 0.55,
    backdropColor: 0xaab0c6,
    backdropEmissive: 0x1e1824,
    hemiSky: 0xdbeafe,
    hemiGround: 0x3b2416,
    hemiIntensity: 1.0,
    keyColor: 0xfff1d6,
    keyIntensity: 2.35,
    rimColor: 0xffcb78,
    rimIntensity: 1.45,
    fillColor: 0x7fb4ff,
    fillIntensity: 0.85,
    courtRoughness: 0.24,
    courtClearcoat: 0.92,
    showLedFascia: true,
    showSpotBeams: true,
    isChainNet: false,
  },
  rucker: {
    bgHex: 0x261816,
    fogHex: 0x2b1a16,
    fogDensity: 0.011,
    backdropPath: './assets/courts/rucker.jpg',
    backdropCropBottom: 0.44,
    backdropCropHeight: 0.56,
    backdropColor: 0xd0baa6,
    backdropEmissive: 0x241710,
    hemiSky: 0xffd7a8,
    hemiGround: 0x3b2f28,
    hemiIntensity: 0.9,
    keyColor: 0xffce8a,
    keyIntensity: 2.05,
    rimColor: 0xff9a44,
    rimIntensity: 1.3,
    fillColor: 0x8ea8d8,
    fillIntensity: 0.65,
    courtRoughness: 0.82,
    courtClearcoat: 0.05,
    showLedFascia: false,
    showSpotBeams: false,
    isChainNet: true,
  },
  venice: {
    bgHex: 0x1a2c44,
    fogHex: 0x223854,
    fogDensity: 0.007,
    backdropPath: './assets/courts/venice.jpg',
    backdropCropBottom: 0.44,
    backdropCropHeight: 0.56,
    backdropColor: 0xc8d8e8,
    backdropEmissive: 0x182432,
    hemiSky: 0xffdfb8,
    hemiGround: 0x3d4854,
    hemiIntensity: 0.78,
    keyColor: 0xffe4b5,
    keyIntensity: 1.75,
    rimColor: 0xffa055,
    rimIntensity: 1.1,
    fillColor: 0x5cc4e4,
    fillIntensity: 0.55,
    courtRoughness: 0.84,
    courtClearcoat: 0.06,
    showLedFascia: false,
    showSpotBeams: false,
    isChainNet: true,
  },
  rooftop: {
    bgHex: 0x070a18,
    fogHex: 0x0a0f24,
    fogDensity: 0.016,
    backdropPath: './assets/courts/rooftop.jpg',
    backdropCropBottom: 0.44,
    backdropCropHeight: 0.56,
    backdropColor: 0x9bb2d8,
    backdropEmissive: 0x121b34,
    hemiSky: 0x8ab4ff,
    hemiGround: 0x1c152e,
    hemiIntensity: 0.92,
    keyColor: 0xdbeaff,
    keyIntensity: 2.1,
    rimColor: 0xff4fd8,
    rimIntensity: 1.55,
    fillColor: 0x2de2e6,
    fillIntensity: 1.1,
    courtRoughness: 0.22,
    courtClearcoat: 0.95,
    showLedFascia: false,
    showSpotBeams: true,
    isChainNet: true,
  },
};

function createCourtSurfaceTextures(courtId: CourtId): {
  map: THREE.CanvasTexture;
  roughMap: THREE.CanvasTexture;
} {
  const W = 2048;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  // Court plane is 28m x 16.5m (playing surface 24m x 14m centered inside apron!)
  const planeW = 28.0;
  const planeH = 16.5;
  const pxPerM_X = W / planeW;
  const pxPerM_Z = H / planeH;
  const toX = (mx: number) => W * 0.5 + mx * pxPerM_X;
  const toY = (mz: number) => H * 0.5 + mz * pxPerM_Z;

  let seed = courtId === 'arena' ? 42 : courtId === 'rucker' ? 99 : courtId === 'venice' ? 137 : 211;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (courtId === 'arena') {
    // Warm golden-honey varnished NBA maple hardwood planks!
    g.fillStyle = '#c88b47';
    g.fillRect(0, 0, W, H);
    const rows = 46;
    const rowH = H / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rand() * 140;
      const y = r * rowH;
      while (x < W) {
        const pw = 88 + rand() * 155;
        const tone = (rand() - 0.5) * 32;
        const R = Math.min(255, Math.max(0, 206 + tone));
        const G = Math.min(255, Math.max(0, 144 + tone * 0.78));
        const B = Math.min(255, Math.max(0, 74 + tone * 0.52));
        g.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`;
        g.fillRect(x, y, pw + 1, rowH + 0.5);
        g.fillStyle = `rgba(92, 48, 16, ${0.04 + rand() * 0.05})`;
        g.fillRect(x, y + rowH * (0.2 + rand() * 0.4), pw, 1.5);
        g.strokeStyle = 'rgba(72, 36, 12, 0.22)';
        g.lineWidth = 1;
        g.strokeRect(x, y, pw, rowH);
        x += pw;
      }
    }
  } else if (courtId === 'rucker') {
    // Weathered Harlem blacktop asphalt with subtle aggregate grain & cracks
    g.fillStyle = '#4c4948';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 6500; i++) {
      const v = 54 + ((rand() * 44) | 0);
      g.fillStyle = `rgba(${v},${v - 2},${v - 3},0.35)`;
      g.fillRect(rand() * W, rand() * H, 2 + rand() * 4, 2 + rand() * 4);
    }
    g.strokeStyle = 'rgba(22, 20, 20, 0.35)';
    g.lineWidth = 2;
    for (let k = 0; k < 14; k++) {
      let cx = rand() * W;
      let cy = rand() * H;
      g.beginPath();
      g.moveTo(cx, cy);
      for (let s = 0; s < 6; s++) {
        cx += (rand() - 0.5) * 90;
        cy += (rand() - 0.5) * 55;
        g.lineTo(cx, cy);
      }
      g.stroke();
    }
  } else if (courtId === 'venice') {
    // Iconic Venice Beach coastal slate-blue acrylic painted outdoor concrete!
    g.fillStyle = '#476e82';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 5500; i++) {
      const v = 56 + ((rand() * 38) | 0);
      g.fillStyle = `rgba(${v},${v + 26},${v + 42},0.32)`;
      g.fillRect(rand() * W, rand() * H, 3 + rand() * 5, 3 + rand() * 5);
    }
  } else {
    // Rain-slicked dark midnight rooftop asphalt with subtle wet puddles
    g.fillStyle = '#1d2236';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4800; i++) {
      const v = 26 + ((rand() * 34) | 0);
      g.fillStyle = `rgba(${v},${v + 6},${v + 18},0.35)`;
      g.fillRect(rand() * W, rand() * H, 3 + rand() * 5, 3 + rand() * 5);
    }
  }

  // Outer perimeter apron
  const xL = toX(-COURT_LENGTH * 0.5);
  const xR = toX(COURT_LENGTH * 0.5);
  const yT = toY(-COURT_WIDTH * 0.5);
  const yB = toY(COURT_WIDTH * 0.5);
  const apronCol =
    courtId === 'arena'
      ? '#161924'
      : courtId === 'rucker'
        ? '#2e2b2b'
        : courtId === 'venice'
          ? '#d6b68a'
          : '#0f1322';
  g.fillStyle = apronCol;
  g.fillRect(0, 0, W, yT);
  g.fillRect(0, yB, W, H - yB);
  g.fillRect(0, 0, xL, H);
  g.fillRect(xR, 0, W - xR, H);

  // Key colors & accent trim per venue
  const keyFill =
    courtId === 'arena'
      ? 'rgba(182, 26, 38, 0.88)'
      : courtId === 'rucker'
        ? 'rgba(20, 96, 102, 0.78)'
        : courtId === 'venice'
          ? 'rgba(232, 92, 74, 0.80)'
          : 'rgba(130, 34, 152, 0.72)';
  const accentCol =
    courtId === 'arena'
      ? '#f5b52e'
      : courtId === 'rucker'
        ? '#f5b52e'
        : courtId === 'venice'
          ? '#16b8c4'
          : '#2de2e6';
  const lineCol = courtId === 'rooftop' ? '#e0f7ff' : '#f7f3ea';

  const keyPxW = KEY_LENGTH * pxPerM_X;
  const keyPxH = KEY_WIDTH * pxPerM_Z;
  const midX = toX(0);
  const midY = toY(0);

  // Painted keys on both ends
  g.fillStyle = keyFill;
  g.fillRect(xL, midY - keyPxH * 0.5, keyPxW, keyPxH);
  g.fillRect(xR - keyPxW, midY - keyPxH * 0.5, keyPxW, keyPxH);

  g.strokeStyle = accentCol;
  g.lineWidth = 6;
  g.strokeRect(xL + 4, midY - keyPxH * 0.5 + 4, keyPxW - 8, keyPxH - 8);
  g.strokeRect(xR - keyPxW + 4, midY - keyPxH * 0.5 + 4, keyPxW - 8, keyPxH - 8);

  // Outer boundary & half-court line
  g.strokeStyle = lineCol;
  g.lineWidth = 7;
  g.strokeRect(xL, yT, xR - xL, yB - yT);
  g.beginPath();
  g.moveTo(midX, yT);
  g.lineTo(midX, yB);
  g.stroke();

  // Center court emblem
  const cRx = 1.95 * pxPerM_X;
  const cRy = 1.95 * pxPerM_Z;
  g.fillStyle = courtId === 'venice' ? '#0f4c5c' : '#141826';
  g.beginPath();
  g.ellipse(midX, midY, cRx, cRy, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = accentCol;
  g.lineWidth = 10;
  g.stroke();
  g.strokeStyle = lineCol;
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(midX, midY, cRx * 0.84, cRy * 0.84, 0, 0, Math.PI * 2);
  g.stroke();

  g.fillStyle = accentCol;
  g.font = '900 32px Impact, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const topWord =
    courtId === 'arena' ? 'STREET' : courtId === 'rucker' ? 'RUCKER' : courtId === 'venice' ? 'VENICE' : 'SKYLINE';
  const botWord =
    courtId === 'arena' ? 'LEGENDS' : courtId === 'rucker' ? 'PARK NYC' : courtId === 'venice' ? 'BEACH' : 'ROOFTOP';
  g.fillText(topWord, midX, midY - 18);
  g.fillStyle = '#ffffff';
  g.font = '900 28px Impact, "Arial Black", sans-serif';
  g.fillText(botWord, midX, midY + 18);

  // Free throw circles, key lines & 3-point arcs matching exact gameplay THREE_PT_RADIUS!
  for (const side of [-1, 1]) {
    const baseX = side === 1 ? xR : xL;
    const ftX = side === 1 ? xR - keyPxW : xL + keyPxW;
    const hoopPx = toX(side * HOOP_X);

    g.strokeStyle = lineCol;
    g.lineWidth = 6;
    g.strokeRect(side === 1 ? xR - keyPxW : xL, midY - keyPxH * 0.5, keyPxW, keyPxH);

    // Free-throw circle
    g.beginPath();
    g.ellipse(ftX, midY, (KEY_WIDTH * 0.45) * pxPerM_X, (KEY_WIDTH * 0.45) * pxPerM_Z, 0, 0, Math.PI * 2);
    g.stroke();

    // Restricted arc
    g.beginPath();
    g.ellipse(
      hoopPx,
      midY,
      1.1 * pxPerM_X,
      1.1 * pxPerM_Z,
      0,
      side === 1 ? Math.PI * 0.5 : -Math.PI * 0.5,
      side === 1 ? Math.PI * 1.5 : Math.PI * 0.5,
    );
    g.stroke();

    // 3-point arc matching THREE_PT_RADIUS
    const rx3 = THREE_PT_RADIUS * pxPerM_X;
    const ry3 = THREE_PT_RADIUS * pxPerM_Z;
    const cornerZ = Math.min(COURT_WIDTH * 0.5 - 0.85, THREE_PT_RADIUS * 0.94);
    const cornerDy = cornerZ * pxPerM_Z;
    const sinA = Math.min(0.96, cornerZ / THREE_PT_RADIUS);
    const arcAng = Math.asin(sinA);
    const cornerMeetX = hoopPx - side * Math.cos(arcAng) * rx3;

    g.beginPath();
    g.moveTo(baseX, midY - cornerDy);
    g.lineTo(cornerMeetX, midY - cornerDy);
    if (side === 1) {
      g.ellipse(hoopPx, midY, rx3, ry3, 0, Math.PI - arcAng, Math.PI + arcAng, false);
    } else {
      g.ellipse(hoopPx, midY, rx3, ry3, 0, -arcAng, arcAng, false);
    }
    g.lineTo(baseX, midY + cornerDy);
    g.stroke();
  }

  // Roughness map (glossy planks on Arena, puddle gloss on Rooftop, matte asphalt on Rucker/Venice)
  const rc = document.createElement('canvas');
  rc.width = 512;
  rc.height = 256;
  const rg = rc.getContext('2d')!;
  if (courtId === 'arena') {
    rg.fillStyle = '#363636';
    rg.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 44; i++) {
      const v = 38 + ((i * 19) % 28);
      rg.fillStyle = `rgb(${v},${v},${v})`;
      rg.fillRect(0, (i / 44) * 256, 512, 256 / 44);
    }
  } else if (courtId === 'rooftop') {
    rg.fillStyle = '#5a5a5a';
    rg.fillRect(0, 0, 512, 256);
    // Rain puddles (extra mirror-gloss patches)
    for (let i = 0; i < 12; i++) {
      rg.fillStyle = '#181818';
      rg.beginPath();
      rg.ellipse(40 + ((i * 113) % 430), 30 + ((i * 71) % 190), 34, 16, 0.2, 0, Math.PI * 2);
      rg.fill();
    }
  } else {
    rg.fillStyle = '#c8c8c8';
    rg.fillRect(0, 0, 512, 256);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughMap = new THREE.CanvasTexture(rc);
  roughMap.anisotropy = 4;

  return { map, roughMap };
}

function createRibbonTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 96;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#120816');
  grad.addColorStop(0.25, '#8c1824');
  grad.addColorStop(0.5, '#f59e0b');
  grad.addColorStop(0.75, '#dc2626');
  grad.addColorStop(1, '#120816');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 96);

  g.fillStyle = '#fff8e1';
  g.font = '900 32px Impact, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('STREET LEGENDS     ★     JAM ARENA     ★     ON FIRE!     ★', 512, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 1);
  return tex;
}

function createNetTexture(isChain: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 512, 256);
  g.strokeStyle = isChain ? '#cbd5e1' : '#f8f6f0';
  g.lineWidth = isChain ? 6 : 7;
  const cols = 12;
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const y0 = (r / rows) * 256;
    const y1 = ((r + 1) / rows) * 256;
    for (let i = -1; i <= cols; i++) {
      const x0 = ((i + (r % 2) * 0.5) / cols) * 512;
      const xL = x0 - (0.5 / cols) * 512;
      const xR = x0 + (0.5 / cols) * 512;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(xL, y1);
      g.moveTo(x0, y0);
      g.lineTo(xR, y1);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function create3DHoop(side: -1 | 1): Hoop3DInstance {
  const group = new THREE.Group();
  const rimX = side * HOOP_X;
  const dir = -side; // points toward court center

  const baseMat = new THREE.MeshStandardMaterial({ color: 0x161923, roughness: 0.55, metalness: 0.25 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x1e2333, roughness: 0.65, metalness: 0.1 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x2c3242, roughness: 0.32, metalness: 0.8 });

  const baseX = rimX + side * 2.15;
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.96, 1.08), baseMat);
  base.position.set(baseX, 0.48, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.25, 0.34), steelMat);
  post.position.set(baseX - side * 0.28, 1.95, 0);
  post.rotation.z = side * 0.18;
  post.castShadow = true;
  group.add(post);

  const frontPad = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.15, 0.44), padMat);
  frontPad.position.set(baseX - side * 0.48, 1.15, 0);
  frontPad.rotation.z = side * 0.18;
  frontPad.castShadow = true;
  group.add(frontPad);

  const boom = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.24, 0.28), steelMat);
  boom.position.set(rimX + side * 1.18, 3.38, 0);
  boom.castShadow = true;
  group.add(boom);

  // Backboard sits right behind rimX at rimX + side * 0.42
  const boardX = rimX + side * 0.42;
  const boardGroup = new THREE.Group();
  boardGroup.position.set(boardX, 3.42, 0);
  group.add(boardGroup);

  const glassCanvas = document.createElement('canvas');
  glassCanvas.width = 512;
  glassCanvas.height = 320;
  const gg = glassCanvas.getContext('2d')!;
  const sheen = gg.createLinearGradient(0, 0, 512, 320);
  sheen.addColorStop(0, 'rgba(220, 240, 255, 0.24)');
  sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.08)');
  sheen.addColorStop(0.55, 'rgba(255, 255, 255, 0.28)');
  sheen.addColorStop(1, 'rgba(180, 210, 245, 0.14)');
  gg.fillStyle = sheen;
  gg.fillRect(0, 0, 512, 320);
  gg.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  gg.lineWidth = 14;
  gg.strokeRect(10, 10, 492, 300);
  gg.lineWidth = 10;
  gg.strokeRect(176, 152, 160, 128);

  const glassTex = new THREE.CanvasTexture(glassCanvas);
  glassTex.colorSpace = THREE.SRGBColorSpace;
  const glassMat = new THREE.MeshPhysicalMaterial({
    map: glassTex,
    transparent: true,
    opacity: 0.78,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
  });
  const glassMesh = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.18, 1.88), glassMat);
  boardGroup.add(glassMesh);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd8dee9, roughness: 0.25, metalness: 0.85 });
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, 1.94), frameMat);
  topBar.position.y = 0.60;
  boardGroup.add(topBar);
  const botPad = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.08, 1.96), padMat);
  botPad.position.y = -0.60;
  boardGroup.add(botPad);
  for (const s of [-1, 1]) {
    const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.24, 0.055), frameMat);
    sideBar.position.z = s * 0.95;
    boardGroup.add(sideBar);
  }

  // Shot clock box on top of backboard
  const clockBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.44), baseMat);
  clockBox.position.set(side * 0.06, 0.80, 0);
  boardGroup.add(clockBox);

  // Breakaway Rim pivot hinged right at backboard face!
  const rimPivot = new THREE.Group();
  rimPivot.position.set(boardX + dir * 0.06, RIM_Y, 0);
  group.add(rimPivot);

  const bracket = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.12, 0.16),
    new THREE.MeshStandardMaterial({ color: 0xe64815, roughness: 0.35, metalness: 0.6 }),
  );
  bracket.position.set(dir * 0.05, -0.04, 0);
  rimPivot.add(bracket);

  const rimOffset = dir * (0.08 + RIM_RADIUS);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xff4d12,
    emissive: 0x3a0c00,
    emissiveIntensity: 0.4,
    roughness: 0.28,
    metalness: 0.55,
  });
  const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(RIM_RADIUS, 0.024, 14, 36), rimMat);
  rimTorus.rotation.x = Math.PI * 0.5;
  rimTorus.position.set(rimOffset, 0, 0);
  rimTorus.castShadow = true;
  rimPivot.add(rimTorus);

  // Vertex-animated 3D braided net (switches cleanly between white nylon & metallic street chain!)
  const nylonTex = createNetTexture(false);
  const chainTex = createNetTexture(true);
  const netGeo = new THREE.CylinderGeometry(RIM_RADIUS * 0.96, RIM_RADIUS * 0.56, 0.48, 24, 10, true);
  netGeo.translate(0, -0.24, 0);
  const netRestPos = new Float32Array(netGeo.attributes.position.array);
  const netMat = new THREE.MeshStandardMaterial({
    map: nylonTex,
    alphaTest: 0.24,
    transparent: true,
    roughness: 0.55,
    metalness: 0.15,
    emissive: 0x000000,
    side: THREE.DoubleSide,
  });
  const netMesh = new THREE.Mesh(netGeo, netMat);
  netMesh.position.set(rimOffset, -0.01, 0);
  rimPivot.add(netMesh);

  let netPhase = 0;
  let currentChain = false;

  const rimWorldPos = new THREE.Vector3(boardX + dir * (0.14 + RIM_RADIUS), RIM_Y, 0);

  return {
    group,
    rimWorldPos,
    setGlassShattered(shattered: boolean) {
      glassMesh.visible = !shattered;
    },
    updateFromState(state: HoopVisualState, dt: number, isChain: boolean) {
      if (isChain !== currentChain) {
        currentChain = isChain;
        netMat.map = isChain ? chainTex : nylonTex;
        netMat.metalness = isChain ? 0.72 : 0.06;
        netMat.roughness = isChain ? 0.34 : 0.62;
        netMat.needsUpdate = true;
      }

      // Breakaway rim downward flex + backboard shudder!
      const flexRad = Math.max(-0.12, Math.min(0.48, state.rimFlex * 0.45));
      rimPivot.rotation.z = side * flexRad;
      boardGroup.rotation.z = side * (flexRad * 0.16 + Math.sin(netPhase * 28) * state.backboardShake * 0.03);

      // Vertex-whipping nylon/chain net deformation
      netPhase += dt;
      const wave = Math.min(1.4, Math.abs(state.netWave));
      const pos = netGeo.attributes.position;
      if (wave > 0.008) {
        for (let i = 0; i < pos.count; i++) {
          const rx = netRestPos[i * 3];
          const ry = netRestPos[i * 3 + 1];
          const rz = netRestPos[i * 3 + 2];
          const drop = Math.max(0, -ry / 0.48);
          const flare = 1 + wave * Math.sin(netPhase * 19 - drop * 3.4) * 0.42 * drop;
          const swayX = state.netDir * wave * Math.sin(netPhase * 15 - drop * 2.4) * 0.12 * drop * drop;
          const liftY = wave * Math.max(0, Math.sin(netPhase * 17 - drop * 2.1)) * 0.09 * drop;
          pos.setXYZ(i, rx * flare + swayX, ry + liftY, rz * flare);
        }
        pos.needsUpdate = true;
      }

      // Fiery burning rim & net glow when ON FIRE!
      const fire = Math.min(1, state.fireTimer / 1.5);
      rimMat.emissive.setHex(fire > 0.05 ? 0xff5500 : 0x3a0c00);
      rimMat.emissiveIntensity = 0.4 + fire * 2.8;
      netMat.emissive.setHex(fire > 0.05 ? 0xff6a00 : 0x000000);
      netMat.emissiveIntensity = fire * 1.45;
    },
  };
}

export interface Ball3DInstance {
  mesh: THREE.Mesh;
  emitBurst: (pos: THREE.Vector3, count?: number, colorHex?: number) => void;
  updateParticles: (dt: number, onFire: boolean) => void;
}

export function create3DBasketball(scene: THREE.Scene): Ball3DInstance {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#dc5e16';
  g.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 3600; i++) {
    const x = (i * 97) % 512;
    const y = (i * 53) % 256;
    g.fillStyle = i % 2 === 0 ? 'rgba(255,165,86,0.2)' : 'rgba(90,26,4,0.22)';
    g.fillRect(x, y, 2, 2);
  }

  g.strokeStyle = '#161311';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(0, 128);
  g.lineTo(512, 128);
  g.moveTo(128, 0);
  g.lineTo(128, 256);
  g.moveTo(384, 0);
  g.lineTo(384, 256);
  g.stroke();
  g.beginPath();
  g.ellipse(128, 128, 86, 118, 0, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.ellipse(384, 128, 86, 118, 0, 0, Math.PI * 2);
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    bumpMap: tex,
    bumpScale: 0.008,
    roughness: 0.56,
    metalness: 0.04,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 26, 20), mat);
  mesh.castShadow = true;
  scene.add(mesh);

  const flameCanvas = document.createElement('canvas');
  flameCanvas.width = 64;
  flameCanvas.height = 64;
  const fg = flameCanvas.getContext('2d')!;
  const fgrad = fg.createRadialGradient(32, 32, 4, 32, 32, 30);
  fgrad.addColorStop(0, 'rgba(255, 252, 210, 1)');
  fgrad.addColorStop(0.35, 'rgba(255, 134, 20, 0.92)');
  fgrad.addColorStop(0.75, 'rgba(220, 32, 10, 0.45)');
  fgrad.addColorStop(1, 'rgba(180, 10, 0, 0)');
  fg.fillStyle = fgrad;
  fg.fillRect(0, 0, 64, 64);
  const flameTex = new THREE.CanvasTexture(flameCanvas);

  const particles: { sp: THREE.Sprite; vel: THREE.Vector3; life: number; maxLife: number }[] = [];
  for (let i = 0; i < 48; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flameTex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    scene.add(sp);
    particles.push({ sp, vel: new THREE.Vector3(), life: 0, maxLife: 0.4 });
  }
  let pCursor = 0;
  let spawnAcc = 0;

  return {
    mesh,
    emitBurst(pos: THREE.Vector3, count = 22, colorHex = 0xffaa33) {
      for (let i = 0; i < count; i++) {
        const p = particles[pCursor++ % particles.length];
        p.sp.position.copy(pos);
        p.sp.material.color.setHex(colorHex);
        p.vel.set((Math.random() - 0.5) * 4.2, 1.0 + Math.random() * 3.4, (Math.random() - 0.5) * 4.2);
        p.life = 0.28 + Math.random() * 0.28;
        p.maxLife = p.life;
      }
    },
    updateParticles(dt: number, onFire: boolean) {
      mat.emissive.setHex(onFire ? 0xff4500 : 0x000000);
      mat.emissiveIntensity = onFire ? 0.85 : 0;

      if (onFire) {
        spawnAcc += dt * 70;
        while (spawnAcc >= 1) {
          spawnAcc -= 1;
          const p = particles[pCursor++ % particles.length];
          p.sp.material.color.setHex(0xffffff);
          p.sp.position.copy(mesh.position).add(
            new THREE.Vector3(
              (Math.random() - 0.5) * 0.14,
              (Math.random() - 0.5) * 0.14,
              (Math.random() - 0.5) * 0.14,
            ),
          );
          p.vel.set((Math.random() - 0.5) * 0.7, 1.2 + Math.random() * 1.1, (Math.random() - 0.5) * 0.7);
          p.life = 0.22 + Math.random() * 0.2;
          p.maxLife = p.life;
        }
      }

      for (const p of particles) {
        if (p.life > 0) {
          p.life -= dt;
          p.sp.position.addScaledVector(p.vel, dt);
          const u = Math.max(0, p.life / p.maxLife);
          p.sp.material.opacity = u * 0.92;
          const sc = 0.24 + (1 - u) * 0.36;
          p.sp.scale.set(sc, sc, 1);
        } else {
          p.sp.material.opacity = 0;
        }
      }
    },
  };
}

export class Arena3D {
  readonly leftHoop: Hoop3DInstance;
  readonly rightHoop: Hoop3DInstance;
  private scene: THREE.Scene;
  private currentCourt: CourtId = 'arena';
  private courtMat: THREE.MeshPhysicalMaterial;
  private bowlMat: THREE.MeshStandardMaterial;
  private courtsideLed: THREE.Mesh;
  private ribbonTex: THREE.CanvasTexture;
  private spotBeams: THREE.Mesh[] = [];
  private flashSprites: { sp: THREE.Sprite; life: number; maxLife: number }[] = [];
  private hemi: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private texLoader = new THREE.TextureLoader();
  private courtTexCache = new Map<CourtId, { map: THREE.CanvasTexture; roughMap: THREE.CanvasTexture }>();
  private backdropCache = new Map<CourtId, THREE.Texture>();

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // 1. Glossy / Textured 3D Court Surface (28m x 16.5m carrying exact 24m x 14m lines!)
    const initialTex = this.getCourtTextures('arena');
    this.courtMat = new THREE.MeshPhysicalMaterial({
      map: initialTex.map,
      roughnessMap: initialTex.roughMap,
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.92,
      clearcoatRoughness: 0.13,
      reflectivity: 0.85,
    });
    const court = new THREE.Mesh(new THREE.PlaneGeometry(28.0, 16.5), this.courtMat);
    court.rotation.x = -Math.PI * 0.5;
    court.receiveShadow = true;
    scene.add(court);

    const outerFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(76, 56),
      new THREE.MeshStandardMaterial({ color: 0x0d0f18, roughness: 0.88 }),
    );
    outerFloor.rotation.x = -Math.PI * 0.5;
    outerFloor.position.y = -0.02;
    scene.add(outerFloor);

    // 2. Both Pro 3D Glass Hoops at x = +-HOOP_X (+-10.35m)
    this.leftHoop = create3DHoop(-1);
    this.rightHoop = create3DHoop(1);
    scene.add(this.leftHoop.group);
    scene.add(this.rightHoop.group);

    // 3. Curved 3D Arena Amphitheater / Streetball Venue Backdrop Bowl
    const bowlGeo = new THREE.CylinderGeometry(22.5, 19.2, 11.4, 56, 1, true, Math.PI * 0.52, Math.PI * 1.96);
    this.bowlMat = new THREE.MeshStandardMaterial({
      roughness: 0.92,
      metalness: 0.0,
      color: new THREE.Color(0xaab0c6),
      emissive: new THREE.Color(0x1e1824),
      emissiveIntensity: 0.55,
      side: THREE.BackSide,
    });
    const bowl = new THREE.Mesh(bowlGeo, this.bowlMat);
    bowl.position.set(0, 5.2, 3.8);
    scene.add(bowl);

    // 4. Courtside Apron Wall & Glowing LED Fascia along far sideline (z = -8.3m)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x131622, roughness: 0.72, metalness: 0.18 });
    const farWall = new THREE.Mesh(new THREE.BoxGeometry(34, 1.05, 0.4), wallMat);
    farWall.position.set(0, 0.52, -8.35);
    farWall.receiveShadow = true;
    scene.add(farWall);

    this.ribbonTex = createRibbonTexture();
    this.courtsideLed = new THREE.Mesh(
      new THREE.PlaneGeometry(25.5, 0.62),
      new THREE.MeshBasicMaterial({ map: this.ribbonTex }),
    );
    this.courtsideLed.position.set(0, 0.55, -8.12);
    scene.add(this.courtsideLed);

    // Baseline dark barrier walls behind each hoop
    for (const side of [-1, 1]) {
      const bWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 17.0), wallMat);
      bWall.position.set(side * 14.2, 0.55, 0);
      scene.add(bWall);
    }

    // 5. Soft Volumetric Stadium Spotlight Cones from rafters (vertical gradient fade, no harsh edges)
    const beamCanvas = document.createElement('canvas');
    beamCanvas.width = 64;
    beamCanvas.height = 128;
    const bg = beamCanvas.getContext('2d')!;
    const bgrad = bg.createLinearGradient(0, 0, 0, 128);
    bgrad.addColorStop(0, 'rgba(255,244,215,0.85)');
    bgrad.addColorStop(0.55, 'rgba(255,235,190,0.32)');
    bgrad.addColorStop(1, 'rgba(255,235,190,0.0)');
    bg.fillStyle = bgrad;
    bg.fillRect(0, 0, 64, 128);
    const beamTex = new THREE.CanvasTexture(beamCanvas);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe4b2,
      alphaMap: beamTex,
      transparent: true,
      opacity: 0.032,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    for (const bx of [-8.8, 0, 8.8]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(4.4, 14.5, 24, 1, true), beamMat);
      cone.position.set(bx, 7.2, -1.2);
      cone.rotation.z = bx * -0.015;
      scene.add(cone);
      this.spotBeams.push(cone);
    }

    // 6. Camera Flash Sprites in the Stadium Stands
    const flashCanvas = document.createElement('canvas');
    flashCanvas.width = 64;
    flashCanvas.height = 64;
    const fg = flashCanvas.getContext('2d')!;
    const fgrad = fg.createRadialGradient(32, 32, 2, 32, 32, 30);
    fgrad.addColorStop(0, 'rgba(255,255,255,1)');
    fgrad.addColorStop(0.28, 'rgba(255,244,210,0.9)');
    fgrad.addColorStop(1, 'rgba(255,255,255,0)');
    fg.fillStyle = fgrad;
    fg.fillRect(0, 0, 64, 64);
    const flashTex = new THREE.CanvasTexture(flashCanvas);

    for (let i = 0; i < 26; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: flashTex,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      const a = -0.25 + (i / 25) * (Math.PI + 0.5);
      const rad = 18.0 + (i % 3) * 0.8;
      sp.position.set(Math.cos(a) * rad, 1.8 + (i % 5) * 1.15, 3.8 - Math.sin(a) * rad * 0.72);
      sp.scale.set(0.9, 0.9, 1);
      scene.add(sp);
      this.flashSprites.push({ sp, life: 0, maxLife: 0.22 });
    }

    // 7. 3-Point Stadium PBR Lighting + Soft PCF Shadow Map
    this.hemi = new THREE.HemisphereLight(0xdbeafe, 0x3b2416, 1.0);
    scene.add(this.hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    this.keyLight.position.set(2.5, 14.5, 8.5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 36;
    this.keyLight.shadow.camera.left = -15;
    this.keyLight.shadow.camera.right = 15;
    this.keyLight.shadow.camera.top = 10;
    this.keyLight.shadow.camera.bottom = -10;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 3.0;
    scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xffcb78, 1.45);
    this.rimLight.position.set(-4.5, 8.5, -10.0);
    scene.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight(0x7fb4ff, 0.85);
    this.fillLight.position.set(-7.0, 5.5, 7.5);
    scene.add(this.fillLight);

    this.setCourt('arena');
  }

  private getCourtTextures(courtId: CourtId) {
    let cached = this.courtTexCache.get(courtId);
    if (!cached) {
      cached = createCourtSurfaceTextures(courtId);
      this.courtTexCache.set(courtId, cached);
    }
    return cached;
  }

  private getBackdropTexture(courtId: CourtId, cfg: VenueVisualConfig): THREE.Texture {
    let cached = this.backdropCache.get(courtId);
    if (!cached) {
      cached = this.texLoader.load(cfg.backdropPath);
      cached.colorSpace = THREE.SRGBColorSpace;
      cached.wrapS = THREE.RepeatWrapping;
      cached.repeat.set(2.2, cfg.backdropCropHeight);
      cached.offset.set(0.0, cfg.backdropCropBottom);
      this.backdropCache.set(courtId, cached);
    }
    return cached;
  }

  setCourt(courtId: CourtId): void {
    this.currentCourt = courtId;
    const cfg = VENUE_CONFIGS[courtId];
    this.scene.background = new THREE.Color(cfg.bgHex);
    this.scene.fog = new THREE.FogExp2(cfg.fogHex, cfg.fogDensity);

    const ct = this.getCourtTextures(courtId);
    this.courtMat.map = ct.map;
    this.courtMat.roughnessMap = ct.roughMap;
    this.courtMat.roughness = cfg.courtRoughness;
    this.courtMat.clearcoat = cfg.courtClearcoat;
    this.courtMat.needsUpdate = true;

    const bt = this.getBackdropTexture(courtId, cfg);
    this.bowlMat.map = bt;
    this.bowlMat.emissiveMap = bt;
    this.bowlMat.color.setHex(cfg.backdropColor);
    this.bowlMat.emissive.setHex(cfg.backdropEmissive);
    this.bowlMat.needsUpdate = true;

    this.courtsideLed.visible = cfg.showLedFascia;
    for (const beam of this.spotBeams) beam.visible = cfg.showSpotBeams;

    this.hemi.color.setHex(cfg.hemiSky);
    this.hemi.groundColor.setHex(cfg.hemiGround);
    this.hemi.intensity = cfg.hemiIntensity;
    this.keyLight.color.setHex(cfg.keyColor);
    this.keyLight.intensity = cfg.keyIntensity;
    this.rimLight.color.setHex(cfg.rimColor);
    this.rimLight.intensity = cfg.rimIntensity;
    this.fillLight.color.setHex(cfg.fillColor);
    this.fillLight.intensity = cfg.fillIntensity;
  }

  triggerCameraFlashes(intensity = 1.0): void {
    for (const f of this.flashSprites) {
      if (Math.random() < 0.65 * intensity) {
        f.life = 0.08 + Math.random() * 0.28;
        f.maxLife = f.life;
      }
    }
  }

  update(
    dt: number,
    time: number,
    leftState: HoopVisualState,
    rightState: HoopVisualState,
    crowdHype: number,
  ): void {
    const cfg = VENUE_CONFIGS[this.currentCourt];
    this.leftHoop.updateFromState(leftState, dt, cfg.isChainNet);
    this.rightHoop.updateFromState(rightState, dt, cfg.isChainNet);
    this.ribbonTex.offset.x = (time * 0.14) % 1;
    this.bowlMat.emissiveIntensity = 0.52 + crowdHype * 0.28;

    const flashRate = cfg.showLedFascia ? 0.45 + crowdHype * 4.5 : crowdHype * 2.5;
    for (const f of this.flashSprites) {
      if (f.life > 0) {
        f.life -= dt;
        const u = Math.max(0, f.life / f.maxLife);
        f.sp.material.opacity = Math.sin(u * Math.PI);
        const sc = 0.55 + (1 - u) * 0.95;
        f.sp.scale.set(sc, sc, 1);
      } else {
        f.sp.material.opacity = 0;
        if (flashRate > 0.05 && Math.random() < dt * flashRate) {
          f.life = 0.16 + Math.random() * 0.16;
          f.maxLife = f.life;
        }
      }
    }
  }
}
