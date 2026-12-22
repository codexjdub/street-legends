import {
  BACKBOARD_X,
  CourtTheme,
  HALF_LENGTH,
  HALF_WIDTH,
  HOOP_X,
  HoopVisualState,
  KEY_LENGTH,
  KEY_WIDTH,
  RIM_RADIUS,
  RIM_Y,
  THREE_PT_RADIUS,
} from '../types';
import { CourtProjection, HalftonePatterns, VH, VW, hash } from './comicStyle';

export function drawCourtBackground(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  ht: HalftonePatterns,
  proj: CourtProjection,
  time: number,
  crowdHype: number,
): void {
  const horizonY = proj.project(0, 0, -HALF_WIDTH).y;
  const parX = -proj.camX * 14;

  // 1. Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(320, horizonY));
  sky.addColorStop(0, theme.skyTop);
  sky.addColorStop(0.55, theme.skyMid);
  sky.addColorStop(1, theme.skyHorizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VW, VH);

  // Halftone sky band
  const skyHT = theme.hasRain ? ht.cyan : ht.gold;
  if (skyHT) {
    ctx.save();
    ctx.fillStyle = skyHT;
    ctx.fillRect(0, 0, VW, Math.min(260, horizonY * 0.65));
    ctx.restore();
  }

  // Sun / Moon disc with concentric comic rings
  const sunX = (theme.id === 'venice' ? 460 : theme.id === 'rooftop' ? 980 : 345) + parX * 0.2;
  const sunY = theme.id === 'rooftop' ? 124 : 184;
  const sunR = theme.id === 'rooftop' ? 54 : 86;
  ctx.fillStyle = theme.sunColor;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = theme.sunRingColor;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR + 22, 0, Math.PI * 2);
  ctx.stroke();

  // 2. Venue-specific parallax backdrop
  if (theme.hasOcean) {
    drawVeniceBackdrop(ctx, theme, horizonY, parX, time);
  } else if (theme.hasSkyscrapers) {
    drawRooftopBackdrop(ctx, theme, ht, horizonY, parX, time);
  } else {
    drawRuckerBackdrop(ctx, theme, ht, horizonY, parX);
  }

  // 3. Bleachers + animated cheering crowd + chain-link fence
  drawCrowdAndFence(ctx, theme, proj, horizonY, time, crowdHype);

  // 4. Apron & concrete surround
  ctx.fillStyle = theme.apronColor;
  ctx.fillRect(0, horizonY - 2, VW, VH - horizonY + 4);

  // 5. Perspective asphalt court floor
  const bl = proj.project(-HALF_LENGTH, 0, -HALF_WIDTH);
  const br = proj.project(HALF_LENGTH, 0, -HALF_WIDTH);
  const fr = proj.project(HALF_LENGTH, 0, HALF_WIDTH);
  const fl = proj.project(-HALF_LENGTH, 0, HALF_WIDTH);

  const floorGrad = ctx.createLinearGradient(0, bl.y, 0, fl.y);
  floorGrad.addColorStop(0, theme.courtShade);
  floorGrad.addColorStop(0.5, theme.courtBase);
  floorGrad.addColorStop(1, theme.courtShade);

  ctx.beginPath();
  ctx.moveTo(bl.x, bl.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(fr.x, fr.y);
  ctx.lineTo(fl.x, fl.y);
  ctx.closePath();
  ctx.fillStyle = floorGrad;
  ctx.fill();
  if (ht.dark) {
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = ht.dark;
    ctx.fillRect(0, bl.y, VW, fl.y - bl.y);
    ctx.restore();
  }

  // Subtle asphalt seam cracks (inked detail)
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const cx = -9 + i * 3.8 + (hash(i + 4) - 0.5) * 1.4;
    const p1 = proj.project(cx, 0, -HALF_WIDTH + 0.5);
    const p2 = proj.project(cx + 0.9, 0, 0.5);
    const p3 = proj.project(cx - 0.4, 0, HALF_WIDTH - 0.8);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.stroke();
  }

  // Glossy rooftop rain puddles
  if (theme.hasPuddles) {
    const puddles: Array<[number, number, number, number, string]> = [
      [-6.5, 2.2, 2.3, 0.95, 'rgba(56, 189, 248, 0.16)'],
      [0.4, 3.8, 2.8, 1.05, 'rgba(245, 166, 35, 0.17)'],
      [6.8, -1.6, 2.1, 0.85, 'rgba(56, 189, 248, 0.16)'],
      [-2.2, -3.5, 1.9, 0.8, 'rgba(245, 166, 35, 0.14)'],
    ];
    for (const [px, pz, rx, rz, col] of puddles) {
      drawCourtEllipse(ctx, proj, px, pz, rx, rz, col);
    }
  }

  // 6. Painted Keys, 3-point arcs, free-throw circles, sidelines, center emblem
  drawCourtSideMarkings(ctx, theme, ht, proj, -1);
  drawCourtSideMarkings(ctx, theme, ht, proj, 1);

  // Half-court line
  const mc0 = proj.project(0, 0, -HALF_WIDTH);
  const mc1 = proj.project(0, 0, HALF_WIDTH);
  ctx.strokeStyle = theme.lineColor;
  ctx.lineWidth = Math.max(3, 5 * proj.camZoom);
  ctx.beginPath();
  ctx.moveTo(mc0.x, mc0.y);
  ctx.lineTo(mc1.x, mc1.y);
  ctx.stroke();

  // Center emblem circle
  drawCourtEllipse(ctx, proj, 0, 0, 2.2, 2.2, theme.centerColor, theme.lineColor, 4.5);
  drawCourtEllipse(ctx, proj, 0, 0, 1.68, 1.68, theme.courtBase);

  // Stylized crown at center court
  const cc = proj.project(0, 0, 0);
  ctx.save();
  ctx.translate(cc.x, cc.y);
  ctx.scale(cc.scale, cc.scale * 0.44);
  ctx.fillStyle = theme.centerColor;
  ctx.strokeStyle = theme.inkColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-48, 22);
  ctx.lineTo(-40, -28);
  ctx.lineTo(-16, -4);
  ctx.lineTo(0, -38);
  ctx.lineTo(16, -4);
  ctx.lineTo(40, -28);
  ctx.lineTo(48, 22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.font = '800 22px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.lineColor;
  ctx.fillText(theme.centerLabel, 0, 44);
  ctx.restore();

  // Outer inked court boundary
  ctx.strokeStyle = theme.lineColor;
  ctx.lineWidth = Math.max(3.5, 5.5 * proj.camZoom);
  ctx.beginPath();
  ctx.moveTo(bl.x, bl.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(fr.x, fr.y);
  ctx.lineTo(fl.x, fl.y);
  ctx.closePath();
  ctx.stroke();

  // Floodlight volumetric beams on rooftop
  if (theme.hasSkyscrapers) {
    drawRooftopFloods(ctx, proj, time);
  }
}

function drawCourtEllipse(
  ctx: CanvasRenderingContext2D,
  proj: CourtProjection,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  fill?: string,
  stroke?: string,
  lw = 4,
): void {
  const steps = 32;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const pt = proj.project(cx + Math.cos(a) * rx, 0, cz + Math.sin(a) * rz);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(2.5, lw * proj.camZoom);
    ctx.stroke();
  }
}

function drawCourtSideMarkings(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  ht: HalftonePatterns,
  proj: CourtProjection,
  side: -1 | 1,
): void {
  const baseX = side * HALF_LENGTH;
  const topX = side * (HALF_LENGTH - KEY_LENGTH);
  const k0 = proj.project(baseX, 0, -KEY_WIDTH * 0.5);
  const k1 = proj.project(topX, 0, -KEY_WIDTH * 0.5);
  const k2 = proj.project(topX, 0, KEY_WIDTH * 0.5);
  const k3 = proj.project(baseX, 0, KEY_WIDTH * 0.5);

  ctx.beginPath();
  ctx.moveTo(k0.x, k0.y);
  ctx.lineTo(k1.x, k1.y);
  ctx.lineTo(k2.x, k2.y);
  ctx.lineTo(k3.x, k3.y);
  ctx.closePath();
  ctx.fillStyle = theme.keyColor;
  ctx.fill();
  if (ht.dark) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = ht.dark;
    ctx.fillRect(0, Math.min(k0.y, k1.y) - 10, VW, Math.max(k2.y, k3.y) + 20);
    ctx.restore();
  }
  ctx.strokeStyle = theme.lineColor;
  ctx.lineWidth = Math.max(3, 4.5 * proj.camZoom);
  ctx.stroke();

  // Free throw circle
  drawCourtEllipse(ctx, proj, topX, 0, 1.55, 1.55, undefined, theme.lineColor, 4);

  // Restricted arc under hoop
  const hx = side * HOOP_X;
  ctx.strokeStyle = theme.keyAccent;
  ctx.lineWidth = Math.max(2.5, 4 * proj.camZoom);
  ctx.beginPath();
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const a = side < 0 ? -Math.PI * 0.5 + t * Math.PI : Math.PI * 0.5 + t * Math.PI;
    const pt = proj.project(hx + Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();

  // 3-point arc (worth 2 points!)
  ctx.strokeStyle = theme.lineColor;
  ctx.lineWidth = Math.max(3, 5 * proj.camZoom);
  ctx.beginPath();
  const maxAng = Math.PI * 0.48;
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const a = side < 0 ? -maxAng + t * maxAng * 2 : Math.PI - maxAng + t * maxAng * 2;
    const pt = proj.project(hx + Math.cos(a) * THREE_PT_RADIUS, 0, Math.sin(a) * THREE_PT_RADIUS);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();
}

function drawRuckerBackdrop(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  ht: HalftonePatterns,
  horizonY: number,
  parX: number,
): void {
  const bldgs: Array<[number, number, number, number, string, boolean]> = [
    [-120, 145, 190, 320, '#5A312F', false],
    [60, 128, 200, 340, '#442628', true],
    [258, 244, 180, 224, '#693933', false],
    [438, 134, 222, 334, '#4E2C30', false],
    [650, 142, 198, 325, '#5C332F', true],
    [840, 96, 240, 370, '#3C2226', false],
    [1070, 140, 200, 325, '#56302E', false],
    [1260, 118, 210, 350, '#47282A', false],
  ];

  for (const [bx, by, bw, bh, col, hasWaterTower] of bldgs) {
    const x = bx + parX * 0.45;
    const y = by + (horizonY - 430) * 0.45;
    ctx.fillStyle = col;
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = theme.inkColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, bw, bh);

    if (ht.dark) {
      ctx.fillStyle = ht.dark;
      ctx.fillRect(x + bw * 0.68, y, bw * 0.32, bh);
    }

    // Warm apartment windows
    for (let wy = y + 26; wy < horizonY - 38; wy += 40) {
      for (let wx = x + 22; wx < x + bw - 28; wx += 40) {
        if ((Math.round(bx) + wy) % 3 !== 0) {
          ctx.fillStyle = hash(wx + wy) > 0.32 ? '#F7CA6F' : '#242A36';
          ctx.fillRect(wx, wy, 20, 24);
          ctx.strokeStyle = theme.inkColor;
          ctx.lineWidth = 2.4;
          ctx.strokeRect(wx, wy, 20, 24);
        }
      }
    }

    // Iconic NYC rooftop water tower
    if (hasWaterTower) {
      ctx.fillStyle = '#382220';
      ctx.strokeStyle = theme.inkColor;
      ctx.lineWidth = 3;
      ctx.fillRect(x + 62, y - 48, 52, 34);
      ctx.strokeRect(x + 62, y - 48, 52, 34);
      ctx.beginPath();
      ctx.moveTo(x + 56, y - 48);
      ctx.lineTo(x + 88, y - 72);
      ctx.lineTo(x + 120, y - 48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(x + 70, y - 14, 6, 14);
      ctx.fillRect(x + 100, y - 14, 6, 14);
    }
  }
}

function drawVeniceBackdrop(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  horizonY: number,
  parX: number,
  time: number,
): void {
  // Turquoise Pacific Ocean
  const seaY = horizonY - 96;
  ctx.fillStyle = '#1D7487';
  ctx.fillRect(0, seaY, VW, 100);
  ctx.strokeStyle = theme.inkColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, seaY);
  ctx.lineTo(VW, seaY);
  ctx.stroke();

  // Sparkling comic wave dashes
  ctx.fillStyle = 'rgba(255, 242, 190, 0.6)';
  for (let w = 0; w < 16; w++) {
    const wx = ((w * 92 + parX * 0.35 + Math.sin(time * 2 + w) * 14) % (VW + 120)) - 60;
    ctx.fillRect(wx, seaY + 14 + (w % 4) * 18, 52 - (w % 3) * 10, 4);
  }

  // Swaying inked palm trees
  const palms: Array<[number, number]> = [
    [95, 1.05],
    [280, 0.9],
    [760, 0.95],
    [1010, 1.12],
    [1190, 0.96],
  ];
  palms.forEach(([px0, sc], i) => {
    const px = px0 + parX * 0.55;
    const py = horizonY - 8;
    const sway = Math.sin(time * 1.6 + i * 1.3) * 14;
    ctx.strokeStyle = theme.inkColor;
    ctx.lineWidth = 22 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px - 22 * sc, py - 110 * sc, px + sway, py - 215 * sc);
    ctx.stroke();
    ctx.strokeStyle = '#573B2B';
    ctx.lineWidth = 15 * sc;
    ctx.stroke();

    const tx = px + sway;
    const ty = py - 215 * sc;
    [-2.7, -2.05, -1.25, -0.45, 0.25].forEach((a) => {
      ctx.fillStyle = '#1E7052';
      ctx.strokeStyle = theme.inkColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(
        tx + Math.cos(a) * 58 * sc,
        ty + Math.sin(a) * 34 * sc - 22 * sc,
        tx + Math.cos(a) * 98 * sc,
        ty + Math.sin(a) * 54 * sc + 20 * sc,
      );
      ctx.quadraticCurveTo(tx + Math.cos(a) * 48 * sc, ty + Math.sin(a) * 24 * sc, tx, ty);
      ctx.fill();
      ctx.stroke();
    });
  });
}

function drawRooftopBackdrop(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  ht: HalftonePatterns,
  horizonY: number,
  parX: number,
  time: number,
): void {
  const towers: Array<[number, number, number, number]> = [
    [-100, 92, 165, 360],
    [76, 40, 155, 420],
    [244, 128, 172, 330],
    [430, 26, 185, 430],
    [630, 96, 162, 360],
    [806, 54, 180, 400],
    [1002, 108, 170, 350],
    [1184, 62, 190, 395],
  ];

  towers.forEach(([bx, by, bw, bh], i) => {
    const x = bx + parX * 0.38;
    const y = by + (horizonY - 430) * 0.4;
    ctx.fillStyle = i % 2 === 0 ? '#0B1320' : '#0E192B';
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = i % 2 === 0 ? '#38BDF8' : '#F5A623';
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, bw, bh);
    ctx.globalAlpha = 1;

    if (ht.cyan) {
      ctx.fillStyle = ht.cyan;
      ctx.fillRect(x, y, bw * 0.25, bh);
    }

    for (let wy = y + 22; wy < horizonY - 32; wy += 24) {
      for (let wx = x + 16; wx < x + bw - 22; wx += 26) {
        const hv = hash(wx * 3 + wy * 5 + i);
        if (hv > 0.52) {
          ctx.fillStyle = hv > 0.8 ? '#38BDF8' : '#F5B558';
          ctx.globalAlpha = 0.6 + 0.15 * Math.sin(time * 0.5 + hv * 12);
          ctx.fillRect(wx, wy, 12, 7);
        }
      }
    }
    ctx.globalAlpha = 1;
  });
}

function drawRooftopFloods(
  ctx: CanvasRenderingContext2D,
  proj: CourtProjection,
  time: number,
): void {
  const towers = [proj.project(-7.5, 0, -HALF_WIDTH), proj.project(7.5, 0, -HALF_WIDTH)];
  for (const pt of towers) {
    const ly = pt.y - 290 * proj.camZoom;
    ctx.fillStyle = '#1B2738';
    ctx.fillRect(pt.x - 5, ly, 10, pt.y - ly);

    const cone = ctx.createLinearGradient(pt.x, ly, pt.x, pt.y + 180);
    cone.addColorStop(0, `rgba(210, 238, 255, ${0.22 + Math.sin(time * 2) * 0.02})`);
    cone.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(pt.x - 24, ly + 8);
    ctx.lineTo(pt.x + 24, ly + 8);
    ctx.lineTo(pt.x + 240, pt.y + 240);
    ctx.lineTo(pt.x - 240, pt.y + 240);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#EFF8FF';
    ctx.fillRect(pt.x - 26, ly - 4, 52, 12);
    ctx.strokeStyle = '#070A10';
    ctx.lineWidth = 3;
    ctx.strokeRect(pt.x - 26, ly - 4, 52, 12);
  }
}

function drawCrowdAndFence(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  proj: CourtProjection,
  horizonY: number,
  time: number,
  crowdHype: number,
): void {
  // Low concrete graffiti/park wall strip behind spectators
  const wallH = 54;
  ctx.fillStyle = theme.hasSkyscrapers ? '#121A28' : '#312E34';
  ctx.fillRect(0, horizonY - wallH, VW, wallH);
  ctx.strokeStyle = theme.inkColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(-4, horizonY - wallH, VW + 8, wallH);

  // Spectators bobbing/jumping on big plays!
  const hyped = crowdHype > 0.25;
  for (let i = 0; i < 38; i++) {
    const cx = i * 36 + ((hash(i) - 0.5) * 14) - proj.camX * 22;
    if (cx < -30 || cx > VW + 30) continue;
    const h = 30 + hash(i + 19) * 16;
    const jump = hyped
      ? Math.abs(Math.sin(time * 12 + i * 0.9)) * (12 + crowdHype * 10)
      : Math.sin(time * 4.2 + i * 1.1) * 2.5;
    const col = theme.crowdColors[i % 3];
    ctx.fillStyle = col;
    ctx.strokeStyle = theme.inkColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(cx - 11, horizonY - h - jump, 22, h + 6, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = i % 2 === 0 ? '#784E32' : '#B5815B';
    ctx.beginPath();
    ctx.arc(cx, horizonY - h - 8 - jump, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (hyped && i % 2 === 0) {
      ctx.fillStyle = col;
      ctx.fillRect(cx - 14, horizonY - h - 22 - jump, 5, 16);
      ctx.fillRect(cx + 9, horizonY - h - 22 - jump, 5, 16);
    }
  }

  // Chain-link cage overlay along back fence
  const fenceTop = horizonY - 82;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, fenceTop, VW, 82);
  ctx.clip();
  ctx.strokeStyle = theme.hasSkyscrapers ? 'rgba(180,210,235,0.22)' : 'rgba(20,18,26,0.42)';
  ctx.lineWidth = 1.6;
  const off = ((-proj.camX * 28) % 24 + 24) % 24;
  for (let i = -88; i < VW + 88; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i + off, fenceTop);
    ctx.lineTo(i + off + 82, horizonY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + off + 82, fenceTop);
    ctx.lineTo(i + off, horizonY);
    ctx.stroke();
  }
  ctx.restore();

  // Top steel rail
  ctx.fillStyle = '#2A2E38';
  ctx.fillRect(0, fenceTop - 3, VW, 6);
  ctx.strokeStyle = theme.inkColor;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-2, fenceTop - 3, VW + 4, 6);
}

/**
 * Draws stanchion, backboard, back half of rim, and rear net strands (BEFORE the ball).
 */
export function drawHoopBack(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  proj: CourtProjection,
  side: -1 | 1,
  hoop: HoopVisualState,
): void {
  const poleX = side * (BACKBOARD_X + 0.9);
  const bbX = side * BACKBOARD_X;
  const rimX = side * HOOP_X;
  const rimY = RIM_Y - hoop.rimFlex * 0.22;
  const shakeX = hoop.backboardShake * side;

  const base = proj.project(poleX, 0, 0);
  const topPole = proj.project(poleX, 3.8, 0);
  const armEnd = proj.project(bbX, 3.8, 0);
  const bbCenter = proj.project(bbX + shakeX, RIM_Y + 0.42, 0);
  const rimCenter = proj.project(rimX, rimY, 0);
  const rimOuter = proj.project(rimX - side * RIM_RADIUS, rimY, 0);
  const rimSpan = Math.abs(rimCenter.x - rimOuter.x) * 2;
  const sc = rimCenter.scale;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Gooseneck stanchion
  ctx.strokeStyle = theme.inkColor;
  ctx.lineWidth = 22 * sc;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(topPole.x, topPole.y);
  ctx.lineTo(armEnd.x, armEnd.y);
  ctx.stroke();
  ctx.strokeStyle = theme.stanchionColor;
  ctx.lineWidth = 14 * sc;
  ctx.stroke();

  // Safety pad
  const padTop = proj.project(poleX, 1.85, 0);
  ctx.fillStyle = theme.padColor;
  ctx.strokeStyle = theme.inkColor;
  ctx.lineWidth = 3 * sc;
  ctx.fillRect(base.x - 13 * sc, padTop.y, 26 * sc, base.y - padTop.y);
  ctx.strokeRect(base.x - 13 * sc, padTop.y, 26 * sc, base.y - padTop.y);

  // Backboard (frosted acrylic + thick comic frame + red shooter box)
  const bbW = 14 * sc;
  const bbH = 108 * sc;
  ctx.fillStyle = theme.hasSkyscrapers ? 'rgba(190, 224, 250, 0.34)' : 'rgba(242, 246, 252, 0.82)';
  ctx.fillRect(bbCenter.x - bbW * 0.5, bbCenter.y - bbH * 0.5, bbW, bbH);
  ctx.strokeStyle = theme.inkColor;
  ctx.lineWidth = 3.5 * sc;
  ctx.strokeRect(bbCenter.x - bbW * 0.5, bbCenter.y - bbH * 0.5, bbW, bbH);
  ctx.strokeStyle = '#E63946';
  ctx.lineWidth = 2.8 * sc;
  ctx.strokeRect(bbCenter.x - bbW * 0.35, bbCenter.y - 6 * sc, bbW * 0.7, 36 * sc);

  // Rear net strands
  const flare = Math.abs(hoop.netWave) * 14 * sc;
  ctx.strokeStyle = 'rgba(240, 240, 236, 0.65)';
  ctx.lineWidth = Math.max(1.5, 2.2 * sc);
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const tx = rimCenter.x + (t - 0.5) * rimSpan * 0.9;
    const bx = rimCenter.x + (t - 0.5) * rimSpan * 0.52 + (t - 0.5) * flare + hoop.netWave * hoop.netDir * 10 * sc;
    ctx.beginPath();
    ctx.moveTo(tx, rimCenter.y + 1 * sc);
    ctx.lineTo(bx, rimCenter.y + 38 * sc);
    ctx.stroke();
  }

  // Back half of rim arc
  ctx.strokeStyle = theme.inkColor;
  ctx.lineWidth = Math.max(5, 9 * sc);
  ctx.beginPath();
  ctx.ellipse(rimCenter.x, rimCenter.y, rimSpan * 0.54, 5.5 * sc, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = theme.rimColor;
  ctx.lineWidth = Math.max(3, 5 * sc);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws front half of breakaway rim and front net crosshatch (AFTER the ball,
 * so dunks and swishes drop visually INSIDE the net!).
 */
export function drawHoopFront(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  proj: CourtProjection,
  side: -1 | 1,
  hoop: HoopVisualState,
): void {
  const rimX = side * HOOP_X;
  const rimY = RIM_Y - hoop.rimFlex * 0.22;
  const rimCenter = proj.project(rimX, rimY, 0);
  const rimOuter = proj.project(rimX - side * RIM_RADIUS, rimY, 0);
  const rimSpan = Math.abs(rimCenter.x - rimOuter.x) * 2;
  const sc = rimCenter.scale;
  const flare = Math.abs(hoop.netWave) * 16 * sc;

  ctx.save();
  ctx.lineCap = 'round';

  // Front crisp crosshatch chain/nylon net
  ctx.strokeStyle = theme.hasSkyscrapers ? 'rgba(220, 240, 255, 0.92)' : '#F8F5EE';
  ctx.lineWidth = Math.max(1.8, 2.5 * sc);
  const netH = 38 * sc;
  const swing = hoop.netWave * hoop.netDir * 12 * sc;
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const tx = rimCenter.x + (t - 0.5) * rimSpan * 0.94;
    const bx = rimCenter.x + (t - 0.5) * rimSpan * 0.54 + (t - 0.5) * flare + swing;
    ctx.beginPath();
    ctx.moveTo(tx, rimCenter.y + 2 * sc);
    ctx.lineTo(bx, rimCenter.y + netH);
    ctx.stroke();

    if (i < 5) {
      const ntx = rimCenter.x + ((i + 1) / 5 - 0.5) * rimSpan * 0.94;
      const mx = (tx + bx) * 0.5;
      const my = rimCenter.y + netH * 0.5;
      ctx.beginPath();
      ctx.moveTo(tx, rimCenter.y + 6 * sc);
      ctx.lineTo(ntx, my);
      ctx.moveTo(ntx, rimCenter.y + 6 * sc);
      ctx.lineTo(mx, my);
      ctx.stroke();
    }
  }

  // Front rim arc
  ctx.strokeStyle = theme.inkColor;
  ctx.lineWidth = Math.max(5.5, 9.5 * sc);
  ctx.beginPath();
  ctx.ellipse(rimCenter.x, rimCenter.y, rimSpan * 0.54, 5.8 * sc, 0, 0, Math.PI);
  ctx.stroke();
  ctx.strokeStyle = theme.rimColor;
  ctx.lineWidth = Math.max(3, 5.2 * sc);
  ctx.stroke();

  ctx.restore();
}
