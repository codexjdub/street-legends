import * as THREE from 'three';
import {
  BACKBOARD_Z,
  COURT_BACK_Z,
  COURT_FRONT_Z,
  COURT_HALF_W,
  KEY_FRONT_Z,
  KEY_HALF_W,
  RIM_Y,
  RIM_Z,
  THREE_ARC_R,
  type VenueId,
} from './typesV4';

function makeRng(seed0: number) {
  let s = seed0 >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g, w, h);
  return c;
}

function toTex(c: HTMLCanvasElement, repeatX = 1, repeatY = 1, isColor = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  t.anisotropy = 8;
  return t;
}

function paintBrickCanvas(w: number, h: number, baseHex: string, mortarHex: string, bw: number, bh: number, seed = 7) {
  const rnd = makeRng(seed);
  return makeCanvas(w, h, (g) => {
    g.fillStyle = mortarHex;
    g.fillRect(0, 0, w, h);
    const col = new THREE.Color(baseHex);
    const r0 = col.r * 255;
    const g0 = col.g * 255;
    const b0 = col.b * 255;
    for (let row = 0; row * bh < h; row++) {
      const ox = (row % 2) * (bw * 0.5);
      for (let c = -1; c * bw < w + bw; c++) {
        const d = (rnd() - 0.5) * 34;
        const R = Math.max(0, Math.min(255, r0 + d));
        const G = Math.max(0, Math.min(255, g0 + d * 0.85));
        const B = Math.max(0, Math.min(255, b0 + d * 0.72));
        g.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`;
        g.fillRect(c * bw + ox + 1.5, row * bh + 1.5, bw - 3, bh - 3);
      }
    }
  });
}

function paintBrickBump(w: number, h: number, bw: number, bh: number) {
  return makeCanvas(w, h, (g) => {
    g.fillStyle = '#383838';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#d4d4d4';
    for (let row = 0; row * bh < h; row++) {
      const ox = (row % 2) * (bw * 0.5);
      for (let c = -1; c * bw < w + bw; c++) {
        g.fillRect(c * bw + ox + 1.5, row * bh + 1.5, bw - 3, bh - 3);
      }
    }
  });
}

function buildSkyDome(topHex: string, midHex: string, horizonHex: string, sunHex?: string): THREE.Mesh {
  const c = makeCanvas(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0.0, topHex);
    gr.addColorStop(0.42, midHex);
    gr.addColorStop(0.62, horizonHex);
    gr.addColorStop(1.0, horizonHex);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    if (sunHex) {
      const sg = g.createRadialGradient(w * 0.76, h * 0.44, 6, w * 0.76, h * 0.44, 150);
      sg.addColorStop(0, sunHex);
      sg.addColorStop(0.28, `${sunHex}99`);
      sg.addColorStop(1, `${sunHex}00`);
      g.fillStyle = sg;
      g.fillRect(0, 0, w, h);
    }
  });
  const tex = toTex(c, 1, 1, true);
  return new THREE.Mesh(
    new THREE.SphereGeometry(68, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
}

/**
 * Weathered 2048x2048 half-court outdoor painted asphalt with authentic cracks, scuffs,
 * paint wear, aggregate grain, and subtle fence-edge ambient occlusion!
 */
function createCourtTexture(venue: VenueId): THREE.CanvasTexture {
  const W = 2048;
  const H = 2048;
  const rnd = makeRng(venue === 'rucker' ? 401 : venue === 'venice' ? 709 : 991);
  // Court mesh covers x in [-9, +9] (18m) and z in [-4.5, +13.5] (18m)
  const X0 = -9;
  const Z0 = -4.5;
  const SPAN = 18;
  const toX = (mx: number) => ((mx - X0) / SPAN) * W;
  const toY = (mz: number) => ((mz - Z0) / SPAN) * H;
  const pxPerM = W / SPAN;

  const palette =
    venue === 'rucker'
      ? {
          apron: '#2a2a2e',
          court: '#8f4634', // iconic weathered NYC terracotta-rust asphalt!
          key: '#b38945', // warm ochre-gold painted lane!
          line: '#e8e0cf',
          rimFill: '#8b3e2e',
        }
      : venue === 'venice'
        ? {
            apron: '#bfa582',
            court: '#3f6d7d', // Pacific slate-teal painted concrete!
            key: '#c45b42', // sunset coral lane!
            line: '#f0ead8',
            rimFill: '#b55038',
          }
        : {
            apron: '#131622',
            court: '#222838', // rain-slicked midnight charcoal rooftop!
            key: '#392859', // deep electric violet lane!
            line: '#bce7f5',
            rimFill: '#452b6d',
          };

  const c = makeCanvas(W, H, (g) => {
    // 1. Outer apron
    g.fillStyle = palette.apron;
    g.fillRect(0, 0, W, H);

    // 2. Main half-court surface
    const cl = toX(-COURT_HALF_W);
    const cr = toX(COURT_HALF_W);
    const ct = toY(COURT_BACK_Z);
    const cb = toY(COURT_FRONT_Z);
    g.fillStyle = palette.court;
    g.fillRect(cl, ct, cr - cl, cb - ct);

    // 3. Painted lane (key) + free-throw top circle
    const kl = toX(-KEY_HALF_W);
    const kw = KEY_HALF_W * 2 * pxPerM;
    const kh = (KEY_FRONT_Z - COURT_BACK_Z) * pxPerM;
    g.fillStyle = palette.key;
    g.fillRect(kl, ct, kw, kh);

    // Subtle center top-of-key emblem
    const ftX = toX(0);
    const ftY = toY(KEY_FRONT_Z);
    g.save();
    g.beginPath();
    g.arc(ftX, ftY, 1.8 * pxPerM, 0, Math.PI * 2);
    g.fillStyle = venue === 'rucker' ? 'rgba(42, 34, 28, 0.22)' : 'rgba(20, 28, 38, 0.22)';
    g.fill();
    g.restore();

    // 4. Crisp weathered painted court lines
    g.strokeStyle = palette.line;
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.strokeRect(cl, ct, cr - cl, cb - ct);
    g.strokeRect(kl, ct, kw, kh);

    // Free-throw circle (solid front, dashed back)
    g.beginPath();
    g.arc(ftX, ftY, 1.8 * pxPerM, 0, Math.PI);
    g.stroke();
    g.save();
    g.setLineDash([22, 18]);
    g.beginPath();
    g.arc(ftX, ftY, 1.8 * pxPerM, Math.PI, Math.PI * 2);
    g.stroke();
    g.restore();

    // Lane hash ticks
    for (const tz of [0.3, 1.25, 2.2, 3.0]) {
      const ty = toY(tz);
      g.beginPath();
      g.moveTo(kl - 26, ty);
      g.lineTo(kl, ty);
      g.moveTo(kl + kw, ty);
      g.lineTo(kl + kw + 26, ty);
      g.stroke();
    }

    // Restricted arc under hoop
    g.beginPath();
    g.arc(toX(0), toY(RIM_Z), 1.22 * pxPerM, 0, Math.PI);
    g.stroke();

    // 3-Point Arc + straight corner sidelines!
    const rimPxX = toX(0);
    const rimPxY = toY(RIM_Z);
    const arcR = THREE_ARC_R * pxPerM;
    const cornerX = COURT_HALF_W - 0.72;
    const cornerAngle = Math.acos(Math.min(0.99, cornerX / THREE_ARC_R));
    const cornerZ = Math.sin(cornerAngle) * THREE_ARC_R;
    g.beginPath();
    g.moveTo(toX(-cornerX), ct);
    g.lineTo(toX(-cornerX), toY(cornerZ));
    g.arc(rimPxX, rimPxY, arcR, Math.PI - cornerAngle, cornerAngle, true);
    g.lineTo(toX(cornerX), ct);
    g.stroke();

    // 5. Realistic weathered asphalt grit, tire/shoe scuffs, and branching cracks!
    for (let i = 0; i < 24000; i++) {
      const a = 0.04 + rnd() * 0.14;
      const dark = rnd() > 0.45;
      g.fillStyle = dark ? `rgba(14,12,11,${a})` : `rgba(235,222,205,${a * 0.65})`;
      const s = 1.5 + rnd() * 4.5;
      g.fillRect(rnd() * W, rnd() * H, s, s);
    }

    // Paint wear scuffs inside the paint & wings (makes asphalt look lived-in!)
    for (let i = 0; i < 42; i++) {
      const sx = cl + rnd() * (cr - cl);
      const sy = ct + rnd() * (cb - ct);
      const sr = 28 + rnd() * 95;
      const sg = g.createRadialGradient(sx, sy, 2, sx, sy, sr);
      sg.addColorStop(0, `rgba(28, 25, 24, ${0.06 + rnd() * 0.12})`);
      sg.addColorStop(1, 'rgba(28, 25, 24, 0)');
      g.fillStyle = sg;
      g.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    }

    // Realistic jagged asphalt cracks
    g.strokeStyle = 'rgba(15, 13, 12, 0.52)';
    for (let k = 0; k < 18; k++) {
      let cx = cl + rnd() * (cr - cl);
      let cy = ct + rnd() * (cb - ct);
      g.lineWidth = 1.6 + rnd() * 2.2;
      g.beginPath();
      g.moveTo(cx, cy);
      const segs = 5 + ((rnd() * 7) | 0);
      let ang = rnd() * Math.PI * 2;
      for (let s = 0; s < segs; s++) {
        ang += (rnd() - 0.5) * 1.1;
        const len = 18 + rnd() * 48;
        cx += Math.cos(ang) * len;
        cy += Math.sin(ang) * len;
        g.lineTo(cx, cy);
      }
      g.stroke();
    }

    // Subtle edge AO darkening along the 3 cage walls so the cage grounds tightly onto the concrete!
    const topAo = g.createLinearGradient(0, toY(-3.6), 0, toY(-0.5));
    topAo.addColorStop(0, 'rgba(8,6,6,0.52)');
    topAo.addColorStop(1, 'rgba(8,6,6,0)');
    g.fillStyle = topAo;
    g.fillRect(0, toY(-3.6), W, toY(-0.5) - toY(-3.6));
  });

  return toTex(c, 1, 1, true);
}

/** Weathered Harlem Brick Wall with layered wildstyle graffiti STREET LEGENDS mural! */
function buildGraffitiMural(): THREE.Group {
  const G = new THREE.Group();
  const wM = 16.2;
  const hM = 4.4;
  const W = 2048;
  const H = 560;
  const brickC = paintBrickCanvas(W, H, '#6c382c', '#3b2c26', 32, 13, 21);
  const bumpC = paintBrickBump(W >> 1, H >> 1, 16, 6.5);
  const g = brickC.getContext('2d')!;
  const rnd = makeRng(88);

  // Paint wildstyle streetball mural layered onto the brick
  const paint = makeCanvas(W, H, (p) => {
    // Background spray-paint splatter clouds (teal, gold, crimson)
    for (const [cx, cy, r, col] of [
      [W * 0.24, H * 0.54, 290, 'rgba(14, 165, 233, 0.34)'],
      [W * 0.5, H * 0.52, 340, 'rgba(245, 158, 11, 0.38)'],
      [W * 0.76, H * 0.54, 290, 'rgba(225, 29, 72, 0.34)'],
    ] as const) {
      const gr = p.createRadialGradient(cx, cy, 12, cx, cy, r);
      gr.addColorStop(0, col);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      p.fillStyle = gr;
      p.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Main wildstyle graffiti lettering (slightly tilted & shadowed)
    p.save();
    p.translate(W * 0.5, H * 0.52);
    p.rotate(-0.018);
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    p.lineJoin = 'round';
    p.font = 'italic 900 225px Impact, "Arial Black", sans-serif';

    // Deep 3D extrude shadow
    p.fillStyle = '#0e0f17';
    for (let d = 20; d >= 2; d -= 3) {
      p.fillText('STREET LEGENDS', d * 0.85, d);
    }
    // Outer chunky white/cream outline
    p.strokeStyle = '#efe6cf';
    p.lineWidth = 22;
    p.strokeText('STREET LEGENDS', 0, 0);
    // Inner dark ink outline
    p.strokeStyle = '#11131d';
    p.lineWidth = 10;
    p.strokeText('STREET LEGENDS', 0, 0);

    // Rich sunset gold -> tangerine -> crimson gradient fill
    const lg = p.createLinearGradient(0, -110, 0, 110);
    lg.addColorStop(0, '#ffe873');
    lg.addColorStop(0.45, '#f59e0b');
    lg.addColorStop(0.82, '#dc2626');
    lg.addColorStop(1, '#7f1d1d');
    p.fillStyle = lg;
    p.fillText('STREET LEGENDS', 0, 0);

    // Paint drips underneath letters
    p.fillStyle = '#d97706';
    for (let i = 0; i < 36; i++) {
      const dx = (rnd() - 0.5) * 1450;
      const dy = 70 + rnd() * 25;
      const dl = 18 + rnd() * 75;
      p.fillRect(dx, dy, 4 + rnd() * 5, dl);
      p.beginPath();
      p.arc(dx + 3, dy + dl, 3.5, 0, Math.PI * 2);
      p.fill();
    }
    p.restore();

    // Street tags on sides ("RUCKER · 155TH", "NYC")
    p.save();
    p.font = 'italic 900 54px "Comic Sans MS", cursive, sans-serif';
    p.fillStyle = 'rgba(56, 189, 248, 0.72)';
    p.translate(220, H * 0.82);
    p.rotate(-0.08);
    p.fillText('155TH ST · HARLEM', 0, 0);
    p.restore();

    p.save();
    p.font = 'italic 900 52px "Comic Sans MS", cursive, sans-serif';
    p.fillStyle = 'rgba(251, 191, 36, 0.74)';
    p.translate(W - 360, H * 0.83);
    p.rotate(0.06);
    p.fillText('NO BLOOD NO FOUL', 0, 0);
    p.restore();
  });

  // Composite weathered paint onto brick + multiply brick mortar texture + bottom grime AO
  g.save();
  g.globalAlpha = 0.88;
  g.drawImage(paint, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = 0.28;
  g.drawImage(bumpC, 0, 0, W, H);
  g.restore();

  const grime = g.createLinearGradient(0, H * 0.65, 0, H);
  grime.addColorStop(0, 'rgba(18,12,10,0)');
  grime.addColorStop(1, 'rgba(18,12,10,0.68)');
  g.fillStyle = grime;
  g.fillRect(0, 0, W, H);

  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(wM, hM),
    new THREE.MeshStandardMaterial({
      map: toTex(brickC, 1, 1, true),
      bumpMap: toTex(bumpC, 1, 1, false),
      bumpScale: 0.08,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  face.position.set(0, hM * 0.5, 0);
  face.receiveShadow = true;
  G.add(face);

  // Solid brick backing + limestone coping cap on top of wall
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(wM, hM, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x4b2a22, roughness: 0.95 }),
  );
  back.position.set(0, hM * 0.5, -0.3);
  back.castShadow = true;
  back.receiveShadow = true;
  G.add(back);

  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(wM + 0.3, 0.24, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x8d8276, roughness: 0.9 }),
  );
  cap.position.set(0, hM + 0.1, -0.25);
  cap.castShadow = true;
  G.add(cap);
  return G;
}

/** Procedural 3D Harlem Brownstone Tenement with windows, lintels, AC units, cornice & 3D iron fire escapes! */
function buildBrownstone(
  w: number,
  h: number,
  d: number,
  brickHex: string,
  stoneHex: string,
  escapeXs: number[],
  seed: number,
): THREE.Group {
  const G = new THREE.Group();
  const rnd = makeRng(seed);
  const px = 48;
  const cw = Math.round(w * px);
  const ch = Math.round(h * px);
  const c = paintBrickCanvas(cw, ch, brickHex, '#382a24', 18, 7, seed);
  const g = c.getContext('2d')!;

  const colW = 2.45 * px;
  const floorH = 3.05 * px;
  const cols = Math.max(2, Math.floor(cw / colW));
  const mx = (cw - cols * colW) * 0.5;

  for (let r = 0; r * floorH < ch - floorH * 0.45; r++) {
    for (let col = 0; col < cols; col++) {
      const wx = mx + col * colW + colW * 0.24;
      const wy = ch - (r + 1) * floorH + floorH * 0.14;
      const ww = colW * 0.52;
      const wh = floorH * 0.58;

      // Limestone lintel + sill
      g.fillStyle = stoneHex;
      g.fillRect(wx - 6, wy - 14, ww + 12, 14);
      g.fillRect(wx - 6, wy + wh, ww + 12, 8);
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(wx - 6, wy + wh + 8, ww + 12, 5);

      // Glass window with warm sunset reflection or warm indoor glow
      const lit = rnd();
      const wg = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
      wg.addColorStop(0, lit < 0.28 ? '#e6a86a' : '#2a3340');
      wg.addColorStop(0.55, lit < 0.16 ? '#9a6838' : '#181e27');
      wg.addColorStop(1, '#10141b');
      g.fillStyle = wg;
      g.fillRect(wx, wy, ww, wh);

      // Window blinds & mullions
      if (rnd() < 0.48) {
        g.fillStyle = ['#d6c9ae', '#b9a686', '#8d9ca8'][(rnd() * 3) | 0];
        g.fillRect(wx, wy, ww, wh * (0.2 + rnd() * 0.38));
      }
      g.strokeStyle = '#1b1817';
      g.lineWidth = 4;
      g.strokeRect(wx, wy, ww, wh);
      g.beginPath();
      g.moveTo(wx, wy + wh * 0.5);
      g.lineTo(wx + ww, wy + wh * 0.5);
      g.stroke();

      // Occasional window AC unit
      if (rnd() < 0.2) {
        g.fillStyle = '#9aa09c';
        g.fillRect(wx + 5, wy + wh * 0.62, ww - 10, wh * 0.38);
        g.fillStyle = '#4e5250';
        for (let i = 0; i < 5; i++) g.fillRect(wx + 8, wy + wh * 0.67 + i * 6, ww - 16, 2.5);
      }
    }
  }

  const bodyMat = new THREE.MeshStandardMaterial({ color: brickHex, roughness: 0.92 });
  const frontMat = new THREE.MeshStandardMaterial({ map: toTex(c, 1, 1, true), roughness: 0.88 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
    bodyMat,
    bodyMat,
    bodyMat,
    bodyMat,
    frontMat,
    bodyMat,
  ]);
  box.position.set(0, h * 0.5, 0);
  box.castShadow = false;
  box.receiveShadow = true;
  G.add(box);

  // Roof cornice trim
  const corniceMat = new THREE.MeshStandardMaterial({ color: 0x3b2c26, roughness: 0.85 });
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.48, d + 0.45), corniceMat);
  cornice.position.set(0, h + 0.12, 0.12);
  G.add(cornice);

  // 3D Iron Fire Escapes with balconies & zigzag ladders!
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1d1b1c, roughness: 0.6, metalness: 0.55 });
  const zf = d * 0.5;
  for (const ex of escapeXs) {
    for (let fl = 1; fl * 3.05 < h - 1.2; fl++) {
      const y = fl * 3.05 + 0.2;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.07, 0.95), ironMat);
      deck.position.set(ex, y, zf + 0.48);
      G.add(deck);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.04, 0.04), ironMat);
      rail.position.set(ex, y + 0.85, zf + 0.94);
      G.add(rail);
      for (let p = -1.5; p <= 1.55; p += 0.3) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.85, 0.025), ironMat);
        bar.position.set(ex + p, y + 0.42, zf + 0.94);
        G.add(bar);
      }
      const dir = fl % 2 ? 1 : -1;
      const stair = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.6, 0.24), ironMat);
      stair.position.set(ex + 0.15 * dir, y - 1.4, zf + 0.52);
      stair.rotation.z = 0.68 * dir;
      G.add(stair);
    }
  }
  return G;
}

/** 3D Chain-link fence section with crisp alphaToCoverage diamond wire + steel poles/rails */
let sharedChainTex: THREE.CanvasTexture | null = null;
function buildFenceSpan(len: number, h: number, colorHex = 0xa8b0b8): THREE.Group {
  if (!sharedChainTex) {
    const c = makeCanvas(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128);
      g.lineWidth = 10;
      g.strokeStyle = '#d4d8dc';
      g.beginPath();
      g.moveTo(-8, -8);
      g.lineTo(136, 136);
      g.moveTo(136, -8);
      g.lineTo(-8, 136);
      g.stroke();
      g.lineWidth = 3;
      g.strokeStyle = '#6c7278';
      g.beginPath();
      g.moveTo(-4, -12);
      g.lineTo(140, 132);
      g.moveTo(140, -4);
      g.lineTo(-4, 140);
      g.stroke();
    });
    sharedChainTex = toTex(c, 1, 1, true);
    sharedChainTex.wrapS = THREE.RepeatWrapping;
    sharedChainTex.wrapT = THREE.RepeatWrapping;
  }

  const G = new THREE.Group();
  const tex = sharedChainTex.clone();
  tex.needsUpdate = true;
  tex.repeat.set(len / 0.16, h / 0.16);
  const meshMat = new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.34,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    color: colorHex,
    metalness: 0.58,
    roughness: 0.44,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(len, h), meshMat);
  plane.position.set(0, h * 0.5, 0);
  G.add(plane);

  const poleMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.78 });
  const half = len * 0.5;
  for (let x = -half; x <= half + 0.05; x += 2.95) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, h + 0.08, 10), poleMat);
    post.position.set(x, h * 0.5, 0);
    post.castShadow = true;
    G.add(post);
  }
  for (const ry of [0.06, h * 0.5, h]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, len, 8), poleMat);
    rail.rotation.z = Math.PI * 0.5;
    rail.position.set(0, ry, 0);
    G.add(rail);
  }
  return G;
}

/** Real 3D branching urban tree with hundreds of instanced dappled leaf cards! */
let sharedLeafTex: THREE.CanvasTexture | null = null;
function buildLeafyTree(height: number, tintHex: number, seed: number): THREE.Group {
  if (!sharedLeafTex) {
    const c = makeCanvas(128, 128, (g) => {
      const r = makeRng(12);
      for (let i = 0; i < 10; i++) {
        g.save();
        g.translate(28 + r() * 72, 28 + r() * 72);
        g.rotate(r() * Math.PI * 2);
        g.fillStyle = ['#ffffff', '#e4ecc8', '#c5d4a0'][i % 3];
        g.beginPath();
        g.ellipse(0, 0, 24, 11, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    });
    sharedLeafTex = toTex(c, 1, 1, true);
  }

  const G = new THREE.Group();
  const rnd = makeRng(seed);
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x524135, roughness: 0.96 });
  const tips: THREE.Vector3[] = [];

  const addLimb = (p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number) => {
    const end = p.clone().addScaledVector(d, len);
    const mid = p.clone().add(end).multiplyScalar(0.5);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.68, rad, len, 6), barkMat);
    cyl.position.copy(mid);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    cyl.castShadow = true;
    G.add(cyl);
    if (depth < 2) tips.push(end);
    if (depth > 0) {
      for (let i = 0; i < 3; i++) {
        const nd = d
          .clone()
          .add(new THREE.Vector3((rnd() - 0.5) * 1.4, 0.1 + rnd() * 0.45, (rnd() - 0.5) * 1.4))
          .normalize();
        addLimb(end, nd, len * 0.72, rad * 0.64, depth - 1);
      }
    }
  };
  addLimb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.03, 1, 0).normalize(), height * 0.36, 0.18, 3);

  const count = tips.length * 16;
  const leafMat = new THREE.MeshStandardMaterial({
    map: sharedLeafTex,
    alphaTest: 0.48,
    side: THREE.DoubleSide,
    roughness: 0.78,
    color: tintHex,
  });
  const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.52, 0.52), leafMat, count);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const tip = tips[i % tips.length];
    dummy.position.set(
      tip.x + (rnd() - 0.5) * 1.8,
      tip.y + (rnd() - 0.45) * 1.4,
      tip.z + (rnd() - 0.5) * 1.8,
    );
    dummy.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
    dummy.scale.setScalar(0.75 + rnd() * 0.7);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    inst.setColorAt(i, col.setHSL(0.2 + rnd() * 0.08, 0.4 + rnd() * 0.25, 0.42 + rnd() * 0.32));
  }
  inst.castShadow = true;
  inst.receiveShadow = true;
  G.add(inst);
  return G;
}

/** Real-time spring-physics 3D Chain Net that physically ripples when the basketball swishes through! */
export class ChainNetV4 {
  readonly lines: THREE.LineSegments;
  private rings = 5;
  private cols = 12;
  private pts: THREE.Vector3[] = [];
  private vel: THREE.Vector3[] = [];
  private rest: THREE.Vector3[] = [];
  private segPairs: Array<[number, number]> = [];
  private posAttr: THREE.BufferAttribute;

  constructor(scene: THREE.Scene) {
    const R0 = 0.23;
    const netLen = 0.46;
    for (let r = 0; r < this.rings; r++) {
      const u = r / (this.rings - 1);
      const rad = R0 * (1 - u * 0.36);
      const y = RIM_Y - 0.02 - u * netLen;
      for (let c = 0; c < this.cols; c++) {
        const ang = ((c + (r % 2) * 0.5) / this.cols) * Math.PI * 2;
        const p = new THREE.Vector3(Math.cos(ang) * rad, y, RIM_Z + Math.sin(ang) * rad);
        this.pts.push(p.clone());
        this.rest.push(p.clone());
        this.vel.push(new THREE.Vector3());
      }
    }

    const idx = (r: number, c: number) => r * this.cols + ((c + this.cols) % this.cols);
    for (let r = 0; r < this.rings - 1; r++) {
      for (let c = 0; c < this.cols; c++) {
        const a = idx(r, c);
        const b1 = idx(r + 1, c);
        const b2 = idx(r + 1, r % 2 === 0 ? c - 1 : c + 1);
        this.segPairs.push([a, b1], [a, b2]);
      }
    }

    const buf = new Float32Array(this.segPairs.length * 6);
    this.posAttr = new THREE.BufferAttribute(buf, 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', this.posAttr);
    this.lines = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0xd8dee6, transparent: true, opacity: 0.9 }),
    );
    scene.add(this.lines);
    this.syncGeometry();
  }

  impulseSwish(dirX = 0, dirZ = 0.4, mag = 3.2): void {
    for (let r = 1; r < this.rings; r++) {
      const k = r / (this.rings - 1);
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        const out = this.pts[i].clone().sub(new THREE.Vector3(0, this.pts[i].y, RIM_Z)).normalize();
        this.vel[i].addScaledVector(out, mag * k * 0.75);
        this.vel[i].x += dirX * mag * 0.35;
        this.vel[i].y += mag * 0.45 * k;
        this.vel[i].z += dirZ * mag * 0.35;
      }
    }
  }

  update(dt: number, ballPos: THREE.Vector3): void {
    const safeDt = Math.min(0.025, Math.max(0.002, dt));
    const pushR = 0.25;
    for (let r = 1; r < this.rings; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        const p = this.pts[i];
        const v = this.vel[i];
        const rest = this.rest[i];

        // Spring back to rest + damping
        v.x += (rest.x - p.x) * 42 * safeDt;
        v.y += (rest.y - p.y) * 48 * safeDt;
        v.z += (rest.z - p.z) * 42 * safeDt;

        // Ball physical push through chain mesh!
        const dx = p.x - ballPos.x;
        const dy = p.y - ballPos.y;
        const dz = p.z - ballPos.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < pushR * pushR && d2 > 1e-5) {
          const d = Math.sqrt(d2);
          const f = (pushR - d) * 32;
          v.x += (dx / d) * f * safeDt;
          v.y += (dy / d) * f * safeDt;
          v.z += (dz / d) * f * safeDt;
        }

        v.multiplyScalar(Math.exp(-5.2 * safeDt));
        p.addScaledVector(v, safeDt);
      }
    }
    this.syncGeometry();
  }

  private syncGeometry(): void {
    const arr = this.posAttr.array as Float32Array;
    for (let i = 0; i < this.segPairs.length; i++) {
      const a = this.pts[this.segPairs[i][0]];
      const b = this.pts[this.segPairs[i][1]];
      const o = i * 6;
      arr[o] = a.x;
      arr[o + 1] = a.y;
      arr[o + 2] = a.z;
      arr[o + 3] = b.x;
      arr[o + 4] = b.y;
      arr[o + 5] = b.z;
    }
    this.posAttr.needsUpdate = true;
  }
}

/** Authentic weathered fan-shaped NYC outdoor streetball backboard, gooseneck pole & double rim! */
function buildOutdoorHoop(): { group: THREE.Group; rimPivot: THREE.Group } {
  const G = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.48, metalness: 0.65 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe24b1d, roughness: 0.36, metalness: 0.55 });

  // Heavy gooseneck steel stanchion + diagonal brace
  const basePole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.75, 14), poleMat);
  basePole.position.set(0, 1.375, -1.9);
  basePole.castShadow = true;
  G.add(basePole);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.6, -1.9),
    new THREE.Vector3(0, 3.12, -1.84),
    new THREE.Vector3(0, 3.45, -1.46),
    new THREE.Vector3(0, 3.52, -0.95),
    new THREE.Vector3(0, 3.52, BACKBOARD_Z - 0.04),
  ]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.095, 12, false), poleMat);
  neck.castShadow = true;
  G.add(neck);

  const braceStart = new THREE.Vector3(0, 2.72, -1.86);
  const braceEnd = new THREE.Vector3(0, 3.12, BACKBOARD_Z - 0.04);
  const braceLen = braceStart.distanceTo(braceEnd);
  const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, braceLen, 10), poleMat);
  brace.position.copy(braceStart).add(braceEnd).multiplyScalar(0.5);
  brace.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    braceEnd.clone().sub(braceStart).normalize(),
  );
  G.add(brace);

  // Extruded classic NYC fan-shaped steel/wood outdoor backboard with rust drips & shooter's square!
  const bw = 1.84;
  const bh = 1.18;
  const shape = new THREE.Shape();
  shape.moveTo(-bw / 2, -bh / 2);
  shape.lineTo(bw / 2, -bh / 2);
  shape.lineTo(bw / 2, bh * 0.12);
  shape.absarc(0, -bh * 0.42, bw * 0.625, 0.62, Math.PI - 0.62, false);
  shape.lineTo(-bw / 2, -bh / 2);

  const faceCanvas = makeCanvas(1024, 768, (g, w, h) => {
    const rnd = makeRng(33);
    g.fillStyle = '#ddd7c9';
    g.fillRect(0, 0, w, h);
    // Subtle weathering & rust stains
    for (let i = 0; i < 65; i++) {
      g.fillStyle = `rgba(115, 62, 34, ${0.06 + rnd() * 0.28})`;
      g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 4, 12 + rnd() * 68);
    }
    // Red outdoor perimeter border & shooter's square
    g.strokeStyle = '#c83424';
    g.lineWidth = 22;
    g.strokeRect(w / 2 - 172, h / 2 + 12, 344, 256);
    g.font = 'italic 900 72px Impact, sans-serif';
    g.fillStyle = 'rgba(28, 30, 38, 0.72)';
    g.fillText('RUCKER', 120, h - 105);
    g.fillStyle = 'rgba(200, 52, 36, 0.78)';
    g.fillText('NYC', w - 250, 260);
  });
  const faceTex = toTex(faceCanvas, 1, 1, true);
  faceTex.repeat.set(1 / 2.0, 1 / 1.5);
  faceTex.offset.set(0.5, 0.44);

  const board = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelSize: 0.012,
      bevelThickness: 0.012,
      bevelSegments: 2,
      curveSegments: 28,
    }),
    [
      new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.62, metalness: 0.14 }),
      new THREE.MeshStandardMaterial({ color: 0x9b2d22, roughness: 0.55, metalness: 0.35 }),
    ],
  );
  board.position.set(0, 3.44, BACKBOARD_Z);
  board.castShadow = true;
  board.receiveShadow = true;
  G.add(board);

  // Double-rim steel torus pivoting from backboard mount for real dunk flex!
  const rimPivot = new THREE.Group();
  rimPivot.position.set(0, RIM_Y, BACKBOARD_Z + 0.04);
  const offsetZ = RIM_Z - (BACKBOARD_Z + 0.04);

  const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.013, 10, 44), rimMat);
  topRing.rotation.x = Math.PI * 0.5;
  topRing.position.set(0, 0, offsetZ);
  topRing.castShadow = true;
  rimPivot.add(topRing);

  const subRing = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.0085, 8, 44), rimMat);
  subRing.rotation.x = Math.PI * 0.5;
  subRing.position.set(0, -0.028, offsetZ);
  rimPivot.add(subRing);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.03), rimMat);
  plate.position.set(0, -0.03, 0.015);
  rimPivot.add(plate);

  G.add(rimPivot);
  return { group: G, rimPivot };
}

/** Detailed retro NYC Boombox on a blue milk crate */
function buildBoombox(): THREE.Group {
  const G = new THREE.Group();
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.36, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.78 }),
  );
  crate.position.set(0, 0.18, 0);
  crate.castShadow = true;
  crate.receiveShadow = true;
  G.add(crate);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.82, 0.38, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x1b1e26, roughness: 0.38, metalness: 0.65 }),
  );
  body.position.set(0, 0.55, 0);
  body.castShadow = true;
  G.add(body);

  const chrome = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.03, 0.04), chrome);
  handle.position.set(0, 0.81, 0);
  G.add(handle);
  for (const sx of [-0.25, 0.25]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.04), chrome);
    strut.position.set(sx, 0.76, 0);
    G.add(strut);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 8, 20), chrome);
    ring.position.set(sx, 0.54, 0.125);
    G.add(ring);
  }
  return G;
}

export class WorldV4 {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly bounce: THREE.DirectionalLight;
  readonly net: ChainNetV4;
  readonly rimPivot: THREE.Group;
  readonly ballMesh: THREE.Mesh;

  private courtMesh: THREE.Mesh;
  private courtMat: THREE.MeshStandardMaterial;
  private courtTexCache = new Map<VenueId, THREE.CanvasTexture>();

  private ruckerEnv = new THREE.Group();
  private veniceEnv = new THREE.Group();
  private rooftopEnv = new THREE.Group();
  private ruckerSky: THREE.Mesh;
  private veniceSky: THREE.Mesh;
  private rooftopSky: THREE.Mesh;

  private palms: THREE.Group[] = [];
  private rainLines: THREE.LineSegments | null = null;
  private rimAngle = 0;
  private rimVel = 0;

  private sunDir = new THREE.Vector3(0.55, 0.52, 0.65).normalize();
  private sunRight = new THREE.Vector3();
  private sunUp = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    // 1. Dramatic golden-hour directional sunlight with crisp tight shadow map (NO washed-out lighting!)
    this.hemi = new THREE.HemisphereLight(0xffdfb5, 0x3b2c26, 0.62);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffdca4, 2.35);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 48;
    const S = 11.5;
    this.sun.shadow.camera.left = -S;
    this.sun.shadow.camera.right = S;
    this.sun.shadow.camera.top = S;
    this.sun.shadow.camera.bottom = -S;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.018;
    this.sun.shadow.radius = 2.2;
    scene.add(this.sun);
    scene.add(this.sun.target);

    // Subtle cool back-fill so shadowed side of athletes reads cleanly without erasing shadows!
    this.bounce = new THREE.DirectionalLight(0x7ea6d8, 0.42);
    this.bounce.position.set(-8, 5, -9);
    scene.add(this.bounce);

    this.computeSunBasis();

    // 2. Ground asphalt half-court (18m x 18m covering court + apron cleanly)
    this.courtMat = new THREE.MeshStandardMaterial({
      map: this.getCourtTex('rucker'),
      roughness: 0.88,
      metalness: 0.03,
    });
    this.courtMesh = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), this.courtMat);
    this.courtMesh.rotation.x = -Math.PI * 0.5;
    this.courtMesh.position.set(0, 0, 4.5);
    this.courtMesh.receiveShadow = true;
    scene.add(this.courtMesh);

    // Outer ground apron extending beneath surrounding buildings
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 90),
      new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.96 }),
    );
    outerGround.rotation.x = -Math.PI * 0.5;
    outerGround.position.set(0, -0.02, 2);
    outerGround.receiveShadow = true;
    scene.add(outerGround);

    // 3. Shared 3-sided 3D chain-link cage wrapping left, back, and right!
    const backFence = buildFenceSpan(14.8, 3.65, 0xaab2ba);
    backFence.position.set(0, 0, -3.55);
    scene.add(backFence);

    const leftFence = buildFenceSpan(15.6, 3.65, 0xaab2ba);
    leftFence.rotation.y = Math.PI * 0.5;
    leftFence.position.set(-7.4, 0, 4.25);
    scene.add(leftFence);

    const rightFence = buildFenceSpan(15.6, 3.65, 0xaab2ba);
    rightFence.rotation.y = -Math.PI * 0.5;
    rightFence.position.set(7.4, 0, 4.25);
    scene.add(rightFence);

    // 4. Outdoor fan-shaped NYC hoop + real spring-physics 3D Chain Net!
    const hoopObj = buildOutdoorHoop();
    scene.add(hoopObj.group);
    this.rimPivot = hoopObj.rimPivot;
    this.net = new ChainNetV4(scene);

    // 5. Realistic 3D pebbled leather basketball with crisp seams
    const bTex = toTex(
      makeCanvas(512, 256, (g, w, h) => {
        g.fillStyle = '#c85216';
        g.fillRect(0, 0, w, h);
        const rnd = makeRng(5);
        for (let i = 0; i < 3200; i++) {
          g.fillStyle = rnd() > 0.5 ? 'rgba(255,155,80,0.16)' : 'rgba(65,20,5,0.2)';
          g.fillRect(rnd() * w, rnd() * h, 2, 2);
        }
        g.strokeStyle = '#181412';
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(0, h * 0.5);
        g.lineTo(w, h * 0.5);
        g.moveTo(w * 0.25, 0);
        g.lineTo(w * 0.25, h);
        g.moveTo(w * 0.75, 0);
        g.lineTo(w * 0.75, h);
        g.stroke();
        g.beginPath();
        g.ellipse(w * 0.5, h * 0.5, w * 0.19, h * 0.44, 0, 0, Math.PI * 2);
        g.stroke();
      }),
      1,
      1,
      true,
    );
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 24, 18),
      new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.62, metalness: 0.04 }),
    );
    this.ballMesh.castShadow = true;
    scene.add(this.ballMesh);

    // 6. Build all 3 rich procedural 3D environments + sky domes!
    this.ruckerSky = buildSkyDome('#2f4c76', '#a46e55', '#e9ae72', '#ffe6a8');
    this.veniceSky = buildSkyDome('#1f4b7e', '#c96f55', '#f2b872', '#fff0b8');
    this.rooftopSky = buildSkyDome('#050814', '#0d152e', '#1a2748');
    scene.add(this.ruckerSky, this.veniceSky, this.rooftopSky);

    this.buildRuckerEnv();
    this.buildVeniceEnv();
    this.buildRooftopEnv();
    scene.add(this.ruckerEnv, this.veniceEnv, this.rooftopEnv);

    this.setVenue('rucker', scene);
  }

  private computeSunBasis(): void {
    this.sunRight.crossVectors(this.sunDir, new THREE.Vector3(0, 1, 0)).normalize();
    this.sunUp.crossVectors(this.sunRight, this.sunDir).normalize();
  }

  private getCourtTex(v: VenueId): THREE.CanvasTexture {
    let t = this.courtTexCache.get(v);
    if (!t) {
      t = createCourtTexture(v);
      this.courtTexCache.set(v, t);
    }
    return t;
  }

  private buildRuckerEnv(): void {
    // Weathered bump-mapped brick STREET LEGENDS mural directly behind the back fence
    const mural = buildGraffitiMural();
    mural.position.set(0, 0, -4.05);
    this.ruckerEnv.add(mural);

    // 3D Harlem brownstone tenements rising behind & beside the cage!
    const bCenter = buildBrownstone(11.5, 16.5, 7.5, '#7c3f31', '#a89a88', [-2.6, 2.8], 101);
    bCenter.position.set(-0.5, 0, -9.8);
    this.ruckerEnv.add(bCenter);

    const bLeft = buildBrownstone(9.2, 14.5, 7.0, '#623a2f', '#9a8e7e', [1.2], 202);
    bLeft.position.set(-11.4, 0, -7.2);
    bLeft.rotation.y = 0.28;
    this.ruckerEnv.add(bLeft);

    const bRight = buildBrownstone(9.6, 15.2, 7.0, '#724634', '#afa18c', [-1.4], 303);
    bRight.position.set(11.6, 0, -7.0);
    bRight.rotation.y = -0.26;
    this.ruckerEnv.add(bRight);

    const bSideL = buildBrownstone(12.0, 13.5, 6.5, '#59362b', '#8d8274', [-2.5, 2.5], 404);
    bSideL.position.set(-13.2, 0, 3.8);
    bSideL.rotation.y = Math.PI * 0.5;
    this.ruckerEnv.add(bSideL);

    const bSideR = buildBrownstone(12.0, 14.0, 6.5, '#6a3c2f', '#9d8f7d', [-2.0, 2.2], 505);
    bSideR.position.set(13.2, 0, 3.8);
    bSideR.rotation.y = -Math.PI * 0.5;
    this.ruckerEnv.add(bSideR);

    // Classic NYC wooden rooftop water tower silhouette!
    const wt = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x5c4433, roughness: 0.92 });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.1, 14), wood);
    tank.position.y = 2.5;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.9, 14), wood);
    roof.position.y = 4.0;
    wt.add(tank, roof);
    for (const [lx, lz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.6, 6), wood);
      leg.position.set(lx, 0.8, lz);
      wt.add(leg);
    }
    wt.position.set(-8.6, 14.4, -7.2);
    this.ruckerEnv.add(wt);

    // 4 real 3D leafy trees rising over the brick mural & corners, casting dappled golden shadows!
    for (const [tx, tz, th, tint, sd] of [
      [-6.8, -5.1, 8.2, 0x5d7c3e, 11],
      [6.4, -5.2, 8.8, 0x6f843a, 22],
      [-9.2, 0.6, 7.6, 0x547438, 33],
      [9.4, 1.2, 8.0, 0x7a8136, 44],
    ] as const) {
      const tr = buildLeafyTree(th, tint, sd);
      tr.position.set(tx, 0, tz);
      this.ruckerEnv.add(tr);
    }

    // Boombox on milk crate + courtside street props near back fence
    const boom = buildBoombox();
    boom.position.set(3.4, 0, -2.95);
    boom.rotation.y = -0.25;
    this.ruckerEnv.add(boom);

    // Red/orange street gear bag & bench on left back sideline
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.3, 0.32),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.85 }),
    );
    bag.position.set(-2.9, 0.15, -2.95);
    bag.rotation.y = 0.22;
    bag.castShadow = true;
    this.ruckerEnv.add(bag);
  }

  private buildVeniceEnv(): void {
    // Weathered coastal sea wall with painted VENICE BEACH surf mural!
    const wallCanvas = makeCanvas(1024, 192, (g, w, h) => {
      g.fillStyle = '#d5bfa0';
      g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 20, 0, h - 18);
      gr.addColorStop(0, '#0ea5e9');
      gr.addColorStop(0.55, '#f59e0b');
      gr.addColorStop(1, '#e11d48');
      g.fillStyle = gr;
      g.fillRect(0, h * 0.42, w, 18);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'italic 900 84px Impact, sans-serif';
      g.strokeStyle = '#1b2634';
      g.lineWidth = 10;
      g.strokeText('VENICE BEACH · CALIFORNIA', w * 0.5, h * 0.52);
      g.fillStyle = '#f8f2e4';
      g.fillText('VENICE BEACH · CALIFORNIA', w * 0.5, h * 0.52);
    });
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(17.5, 1.55, 0.45),
      new THREE.MeshStandardMaterial({ map: toTex(wallCanvas, 1, 1, true), roughness: 0.9 }),
    );
    wall.position.set(0, 0.775, -4.1);
    wall.receiveShadow = true;
    this.veniceEnv.add(wall);

    // Pacific Ocean horizon strip beyond the sand
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 26),
      new THREE.MeshStandardMaterial({ color: 0x1b6894, roughness: 0.28, metalness: 0.14 }),
    );
    ocean.rotation.x = -Math.PI * 0.5;
    ocean.position.set(0, -0.01, -18);
    this.veniceEnv.add(ocean);

    // 6 swaying 3D Pacific palm trees sized so lush green fronds frame the top of the viewport!
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b503c, roughness: 0.95 });
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x26623c, roughness: 0.8, side: THREE.DoubleSide });
    for (const [px, pz, h, lean] of [
      [-7.6, -5.2, 5.6, -0.14],
      [-3.8, -5.8, 6.2, -0.06],
      [3.6, -5.6, 5.9, 0.08],
      [7.6, -5.0, 5.5, 0.14],
      [-9.4, 1.2, 5.8, -0.12],
      [9.4, 1.6, 6.0, 0.12],
    ] as const) {
      const g = new THREE.Group();
      g.position.set(px, 0, pz);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(lean * h * 0.35, h * 0.5, 0),
        new THREE.Vector3(lean * h, h, 0),
      ]);
      const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.15, 7, false), trunkMat);
      trunk.castShadow = true;
      g.add(trunk);

      const crown = new THREE.Group();
      crown.position.set(lean * h, h, 0);
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.42, 3.1, 4), frondMat);
        frond.scale.set(1, 1, 0.18);
        frond.rotation.z = -1.24;
        frond.rotation.y = ang;
        frond.position.set(Math.cos(ang) * 1.18, -0.18, Math.sin(ang) * 1.18);
        frond.castShadow = true;
        crown.add(frond);
      }
      g.add(crown);
      this.palms.push(crown);
      this.veniceEnv.add(g);
    }

    // Classic Venice lifeguard tower with pitched roof & deck rail
    const tower = new THREE.Group();
    const tWood = new THREE.MeshStandardMaterial({ color: 0xdecbb0, roughness: 0.85 });
    const tBlue = new THREE.MeshStandardMaterial({ color: 0x1e88b5, roughness: 0.72 });
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.9, 2.2), tBlue);
    cabin.position.y = 3.2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 0.85, 4), tWood);
    roof.rotation.y = Math.PI * 0.25;
    roof.position.y = 4.55;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.9), tWood);
    deck.position.y = 2.2;
    const stilts = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.2, 1.9), tWood);
    stilts.position.y = 1.1;
    tower.add(cabin, roof, deck, stilts);
    tower.position.set(10.8, 0, -9.0);
    tower.rotation.y = -0.38;
    this.veniceEnv.add(tower);
  }

  private buildRooftopEnv(): void {
    // Concrete parapet + low glowing cyan/magenta neon curbs + 3D downtown illuminated skyscraper skyline!
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.9, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x1e2436, roughness: 0.85 }),
    );
    parapet.position.set(0, 0.45, -3.9);
    this.rooftopEnv.add(parapet);

    const neonCyan = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x22d3ee,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    const neonCurb = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.05, 0.06), neonCyan);
    neonCurb.position.set(0, 0.14, -3.45);
    this.rooftopEnv.add(neonCurb);

    // Glossy rain-slicked wet puddles
    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a1020,
      roughness: 0.05,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.56,
    });
    for (const [px, pz, rx, rz] of [
      [-3.8, 2.4, 1.8, 1.2],
      [4.1, 4.6, 2.1, 1.3],
      [-2.2, 7.2, 1.9, 1.1],
      [3.0, 0.8, 1.5, 1.0],
    ]) {
      const pud = new THREE.Mesh(new THREE.CircleGeometry(1, 24), puddleMat);
      pud.rotation.x = -Math.PI * 0.5;
      pud.scale.set(rx, rz, 1);
      pud.position.set(px, 0.012, pz);
      this.rooftopEnv.add(pud);
    }

    // 3D Downtown Skyscraper Skyline with lit window grids
    const rnd = makeRng(77);
    const skyTex = toTex(
      makeCanvas(256, 512, (g, w, h) => {
        g.fillStyle = '#0c1224';
        g.fillRect(0, 0, w, h);
        for (let y = 8; y < h - 8; y += 16) {
          for (let x = 8; x < w - 8; x += 14) {
            if (rnd() < 0.42) {
              g.fillStyle = rnd() < 0.18 ? '#38bdf8' : rnd() < 0.2 ? '#f472b6' : '#f8d58c';
              g.fillRect(x, y, 8, 9);
            }
          }
        }
      }),
      1,
      1,
      true,
    );
    const towerMat = new THREE.MeshStandardMaterial({
      map: skyTex,
      emissiveMap: skyTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.55,
      roughness: 0.45,
      metalness: 0.35,
    });
    for (const [bx, bz, bw, bh, bd] of [
      [-14, -18, 7, 28, 7],
      [-5, -22, 8, 36, 8],
      [5, -20, 7.5, 32, 7.5],
      [14, -17, 7, 26, 7],
      [-19, -4, 7, 24, 9],
      [19, -3, 7, 27, 9],
    ]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), towerMat);
      m.position.set(bx, bh * 0.5 - 6, bz);
      this.rooftopEnv.add(m);
    }

    // 480 3D falling rain streaks
    const count = 480;
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 18;
      const y = Math.random() * 14;
      const z = -4 + Math.random() * 18;
      pos[i * 6] = x;
      pos[i * 6 + 1] = y;
      pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x - 0.06;
      pos[i * 6 + 4] = y - 0.52;
      pos[i * 6 + 5] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainLines = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.34 }),
    );
    this.rooftopEnv.add(this.rainLines);
  }

  setVenue(venue: VenueId, scene: THREE.Scene): void {
    this.courtMat.map = this.getCourtTex(venue);
    this.courtMat.roughness = venue === 'rooftop' ? 0.42 : 0.88;
    this.courtMat.needsUpdate = true;

    this.ruckerEnv.visible = venue === 'rucker';
    this.veniceEnv.visible = venue === 'venice';
    this.rooftopEnv.visible = venue === 'rooftop';
    this.ruckerSky.visible = venue === 'rucker';
    this.veniceSky.visible = venue === 'venice';
    this.rooftopSky.visible = venue === 'rooftop';

    if (venue === 'rucker') {
      scene.fog = new THREE.FogExp2(0x3a261e, 0.008);
      this.sunDir.set(0.56, 0.58, 0.58).normalize();
      this.sun.color.setHex(0xffd69c);
      this.sun.intensity = 2.55;
      this.hemi.color.setHex(0xffe0b8);
      this.hemi.groundColor.setHex(0x3e2a21);
      this.hemi.intensity = 0.78;
      this.bounce.color.setHex(0x88acd8);
      this.bounce.intensity = 0.42;
    } else if (venue === 'venice') {
      scene.fog = new THREE.FogExp2(0x3a485a, 0.0065);
      this.sunDir.set(0.62, 0.52, 0.58).normalize();
      this.sun.color.setHex(0xffe2ad);
      this.sun.intensity = 2.4;
      this.hemi.color.setHex(0xffe4bc);
      this.hemi.groundColor.setHex(0x344852);
      this.hemi.intensity = 0.72;
      this.bounce.color.setHex(0x68c4e0);
      this.bounce.intensity = 0.4;
    } else {
      scene.fog = new THREE.FogExp2(0x090e1f, 0.011);
      this.sunDir.set(0.36, 0.74, 0.56).normalize();
      this.sun.color.setHex(0xd8ecff);
      this.sun.intensity = 2.35;
      this.hemi.color.setHex(0x6b98dc);
      this.hemi.groundColor.setHex(0x1a1830);
      this.hemi.intensity = 0.7;
      this.bounce.color.setHex(0xd946c8);
      this.bounce.intensity = 0.36;
    }
    this.computeSunBasis();
  }

  triggerRimFlex(mag = 1.0): void {
    this.rimVel += 1.65 * mag;
  }

  update(dt: number, time: number, focusX: number, focusZ: number, ballPos: THREE.Vector3, rimHanging: boolean): void {
    // 1. Texel-snapped directional sun shadow frustum centered right on the action!
    const tx = 23 / this.sun.shadow.mapSize.x;
    const c = new THREE.Vector3(focusX * 0.3, 0, Math.max(0.5, Math.min(6.5, focusZ - 1.2)));
    const a = Math.round(c.dot(this.sunRight) / tx) * tx - c.dot(this.sunRight);
    const u = Math.round(c.dot(this.sunUp) / tx) * tx - c.dot(this.sunUp);
    c.addScaledVector(this.sunRight, a).addScaledVector(this.sunUp, u);
    this.sun.target.position.copy(c);
    this.sun.position.copy(c).addScaledVector(this.sunDir, 22);

    // 2. Breakaway rim flex spring + real physics chain net!
    const restAngle = rimHanging ? 0.1 : 0;
    this.rimVel += (restAngle - this.rimAngle) * 240 * dt - this.rimVel * 8.5 * dt;
    this.rimAngle = Math.max(-0.08, Math.min(0.18, this.rimAngle + this.rimVel * dt));
    this.rimPivot.rotation.x = this.rimAngle;
    this.net.update(dt, ballPos);

    // 3. Venue motion (palms sway, rooftop rain falls)
    if (this.veniceEnv.visible) {
      for (let i = 0; i < this.palms.length; i++) {
        this.palms[i].rotation.z = Math.sin(time * 1.15 + i * 1.3) * 0.055;
      }
    }
    if (this.rooftopEnv.visible && this.rainLines) {
      const arr = this.rainLines.geometry.attributes.position.array as Float32Array;
      const drop = dt * 16.5;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= drop;
        arr[i + 4] -= drop;
        if (arr[i + 1] < 0) {
          arr[i + 1] += 14;
          arr[i + 4] += 14;
        }
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }
  }
}
