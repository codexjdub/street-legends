import {
  BACKBOARD_X,
  CourtTheme,
  HOOP_X,
  HoopVisualState,
  RIM_RADIUS,
  RIM_Y,
} from '../types';
import { AssetStore, HoopAssetMeta } from './AssetStore';
import { CourtProjection, HalftonePatterns, VH, VW } from './comicStyle';

interface PaintedHoopGeom {
  drawW: number;
  drawH: number;
  rimL: number;
  rimR: number;
  rimCX: number;
  rimY: number;
  rimRx: number;
  rimRy: number;
  topY: number;
  leftX: number;
  baseX: number;
  baseY: number;
  sc: number;
}

function computePaintedHoopGeom(
  proj: CourtProjection,
  side: -1 | 1,
  hoop: HoopVisualState,
  meta: HoopAssetMeta,
): PaintedHoopGeom {
  const rimX = side * HOOP_X;
  const shakeX = hoop.backboardShake * side;
  const rimCenter = proj.project(rimX + shakeX * 0.45, RIM_Y, 0);
  const rimFloor = proj.project(rimX, 0, 0);
  const sc = rimCenter.scale;

  // Match real court height: distance from rim midline (meta.rimY) down to asphalt base (1.0)
  const rimToGroundPx = Math.max(115, rimFloor.y - rimCenter.y + 8 * sc);
  const drawH = rimToGroundPx / (1 - meta.rimY);
  const drawW = drawH * (meta.w / meta.h);

  const rimMidNormX = (meta.rimL + meta.rimR) * 0.5;
  const topY = rimCenter.y - meta.rimY * drawH;
  const baseY = topY + drawH;

  // For side = +1 (right hoop, art faces LEFT natively): leftX places rim center right at rimCenter.x
  // For side = -1 (left hoop, art mirrored horizontally): mirror around rimCenter.x
  const rimHalfW = ((meta.rimR - meta.rimL) * 0.5) * drawW;
  const rimL = rimCenter.x - rimHalfW + 1.5 * sc;
  const rimR = rimCenter.x + rimHalfW - 1.5 * sc;
  const rimTop = topY + meta.rimTop * drawH;
  const rimBot = topY + meta.rimBot * drawH;
  const rimY = rimCenter.y;
  const rimRx = Math.max(10, (rimR - rimL) * 0.5);
  const rimRy = Math.max(4.5 * sc, (rimBot - rimTop) * 0.34);

  const leftX = side === 1 ? rimCenter.x - rimMidNormX * drawW : rimCenter.x - (1 - rimMidNormX) * drawW;
  const baseX = side === 1 ? leftX + meta.baseCX * drawW : leftX + (1 - meta.baseCX) * drawW;

  return {
    drawW,
    drawH,
    rimL,
    rimR,
    rimCX: rimCenter.x,
    rimY,
    rimRx,
    rimRy,
    topY,
    leftX,
    baseX,
    baseY,
    sc,
  };
}

function drawDiamondNet(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  g: PaintedHoopGeom,
  side: -1 | 1,
  hoop: HoopVisualState,
  isFront: boolean,
): void {
  const { rimL, rimR, rimY, rimRy, sc } = g;
  const isChain = theme.netType === 'chain';
  const flexY = hoop.rimFlex * 13 * sc;
  const rows = 5;
  const cols = isFront ? 5 : 4;
  const netLen = 40 * sc;
  const insetX = (isFront ? 2.4 : 5.2) * sc;
  const topDrop = isFront ? rimRy * 0.82 : rimRy * 0.14;
  const flare = Math.abs(hoop.netWave) * 14 * sc;
  const swing = hoop.netWave * hoop.netDir * 13 * sc;

  const pts: Array<Array<{ x: number; y: number }>> = [];
  for (let r = 0; r <= rows; r++) {
    const f = r / rows;
    const taper = 1 - f * 0.30;
    const waveBell = Math.sin(f * Math.PI);
    const halfW = ((rimR - rimL) * 0.5 - insetX) * taper + flare * waveBell * (isFront ? 0.55 : 0.38);
    const centerX = (rimL + rimR) * 0.5 + swing * (f * 0.95) * (isFront ? 1.0 : 0.72);
    const rowY = rimY + topDrop + flexY * (0.45 + 0.35 * (1 - f)) + f * netLen - Math.abs(hoop.netWave) * 4.5 * sc * waveBell;

    const rowPts: Array<{ x: number; y: number }> = [];
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const arch = Math.sin(u * Math.PI) * (isFront ? 2.6 : -1.2) * sc * (1 - f * 0.5);
      const x = centerX - halfW + u * halfW * 2;
      const tiltU = side === 1 ? 1 - u : u;
      const rimSlope = flexY * tiltU * (1 - f) * 0.42;
      rowPts.push({ x, y: rowY + arch + rimSlope });
    }
    pts.push(rowPts);
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const strokeMesh = (style: string, width: number, ox = 0, oy = 0) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(0.8, width);
    ctx.beginPath();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const pTL = pts[r][c];
        const pTR = pts[r][c + 1];
        const pBL = pts[r + 1][c];
        const pBR = pts[r + 1][c + 1];
        const mx = (pTL.x + pTR.x + pBL.x + pBR.x) * 0.25;
        const my = (pTL.y + pTR.y + pBL.y + pBR.y) * 0.25;
        ctx.moveTo(pTL.x + ox, pTL.y + oy);
        ctx.lineTo(mx + ox, my + oy);
        ctx.lineTo(pTR.x + ox, pTR.y + oy);
        ctx.moveTo(pBL.x + ox, pBL.y + oy);
        ctx.lineTo(mx + ox, my + oy);
        ctx.lineTo(pBR.x + ox, pBR.y + oy);
      }
    }
    ctx.stroke();
  };

  if (!isFront) {
    strokeMesh('rgba(14, 16, 22, 0.72)', 2.1 * sc, 0, 0.5 * sc);
    strokeMesh(isChain ? 'rgba(142, 156, 174, 0.62)' : 'rgba(220, 214, 200, 0.65)', 1.2 * sc, 0, 0);
  } else {
    strokeMesh('rgba(14, 14, 20, 0.88)', 2.5 * sc, 0.35 * sc, 0.8 * sc);
    strokeMesh(isChain ? 'rgba(202, 214, 228, 0.95)' : 'rgba(246, 240, 228, 0.95)', 1.45 * sc, 0, 0);
    strokeMesh(
      isChain ? 'rgba(255, 242, 208, 0.72)' : 'rgba(255, 255, 255, 0.65)',
      0.68 * sc,
      -0.35 * sc,
      -0.3 * sc,
    );

    // Metallic chain-link knots & warm sunset bottom link glints
    if (isChain) {
      for (let r = 1; r <= rows; r++) {
        for (let c = 0; c <= cols; c++) {
          const p = pts[r][c];
          ctx.fillStyle = r === rows ? '#f6dfb0' : '#dce6f2';
          ctx.beginPath();
          ctx.arc(p.x, p.y, (r === rows ? 1.3 : 1.0) * sc, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.restore();
}

export function drawCourtBackground(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  _ht: HalftonePatterns,
  proj: CourtProjection,
  time: number,
  crowdHype: number,
  assets: AssetStore,
): void {
  const courtImg = assets.getCourt(theme.id);
  const zoom = Math.max(1.04, proj.camZoom);
  const { offX, offY } = proj.getClampedOffsets();

  ctx.save();
  if (courtImg) {
    ctx.translate(VW * 0.5 + offX, VH * 0.5 + offY);
    ctx.scale(zoom, zoom);
    ctx.drawImage(courtImg, -VW * 0.5, -VH * 0.5, VW, VH);

    // Subtle pulsing floodlight / arena spotlight flares
    const flareAlpha =
      (theme.id === 'arena' ? 0.16 : theme.hasSkyscrapers ? 0.2 : 0.14) +
      Math.sin(time * 2.1) * 0.025 +
      crowdHype * 0.06;
    const flares: Array<[number, number, number]> =
      theme.id === 'arena'
        ? [
            [-470, -310, 120],
            [-205, -295, 110],
            [205, -295, 110],
            [470, -310, 120],
          ]
        : [
            [-515, -295, 115],
            [0, -280, 128],
            [505, -295, 115],
          ];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [fx, fy, fr] of flares) {
      const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, fr);
      if (theme.hasSkyscrapers || theme.id === 'arena') {
        g.addColorStop(0, `rgba(230, 242, 255, ${flareAlpha})`);
        g.addColorStop(0.5, `rgba(255, 200, 115, ${flareAlpha * 0.35})`);
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      } else {
        g.addColorStop(0, `rgba(255, 242, 198, ${flareAlpha})`);
        g.addColorStop(0.5, `rgba(245, 176, 72, ${flareAlpha * 0.35})`);
        g.addColorStop(1, 'rgba(245, 130, 32, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.55, theme.skyHorizon);
    sky.addColorStop(0.56, theme.courtBase);
    sky.addColorStop(1, theme.courtShade);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VW, VH);
  }
  ctx.restore();

  if (crowdHype > 0.25) {
    ctx.save();
    const vg = ctx.createRadialGradient(VW * 0.5, VH * 0.5, VW * 0.28, VW * 0.5, VH * 0.5, VW * 0.65);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(10, 8, 6, ${Math.min(0.28, crowdHype * 0.22)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
  }
}

/**
 * Hand-painted gooseneck steel stanchion, scuffed striped pole pad, gusseted struts,
 * translucent tempered-glass backboard, and rear diamond metallic chain-link net.
 */
export function drawHoopBack(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  proj: CourtProjection,
  side: -1 | 1,
  hoop: HoopVisualState,
  assets?: AssetStore,
): void {
  const painted = assets?.getHoop();
  if (painted) {
    const g = computePaintedHoopGeom(proj, side, hoop, painted.meta);
    ctx.save();

    // Grounded asphalt stanchion shadow
    const shGrad = ctx.createRadialGradient(g.baseX, g.baseY - 3 * g.sc, 4 * g.sc, g.baseX, g.baseY - 3 * g.sc, 48 * g.sc);
    shGrad.addColorStop(0, 'rgba(6, 7, 11, 0.72)');
    shGrad.addColorStop(0.65, 'rgba(6, 7, 11, 0.28)');
    shGrad.addColorStop(1, 'rgba(6, 7, 11, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(g.baseX, g.baseY - 3 * g.sc, 48 * g.sc, 12 * g.sc, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw painted gooseneck stanchion & translucent glass backboard (mirrored cleanly for left side)
    ctx.save();
    if (side === -1) {
      ctx.translate(g.leftX + g.drawW, g.topY);
      ctx.scale(-1, 1);
      ctx.drawImage(painted.img, 0, 0, g.drawW, g.drawH);
    } else {
      ctx.drawImage(painted.img, g.leftX, g.topY, g.drawW, g.drawH);
    }
    ctx.restore();

    // Rear half of diamond chain/nylon net (behind ball during swish/slam!)
    drawDiamondNet(ctx, theme, g, side, hoop, false);
    ctx.restore();
    return;
  }

  // Fallback procedural stanchion only while WebP loads
  const poleX = side * (BACKBOARD_X + 1.05);
  const bbX = side * BACKBOARD_X;
  const rimX = side * HOOP_X;
  const rimY = RIM_Y - hoop.rimFlex * 0.24;
  const base = proj.project(poleX, 0, 0);
  const knee = proj.project(poleX, 3.85, 0);
  const armEnd = proj.project(bbX, 3.85, 0);
  const rimCenter = proj.project(rimX, rimY, 0);
  const rimOuter = proj.project(rimX - side * RIM_RADIUS, rimY, 0);
  const rimSpan = Math.abs(rimCenter.x - rimOuter.x) * 2;
  const sc = rimCenter.scale;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = theme.stanchionColor;
  ctx.lineWidth = 14 * sc;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(knee.x, knee.y);
  ctx.lineTo(armEnd.x, armEnd.y);
  ctx.stroke();
  ctx.strokeStyle = theme.rimColor;
  ctx.lineWidth = Math.max(3, 5 * sc);
  ctx.beginPath();
  ctx.ellipse(rimCenter.x, rimCenter.y, rimSpan * 0.56, 5.2 * sc, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Front half of the interlocking diamond chain/nylon net + flexing welded steel
 * orange double-rim drawn AFTER players & ball so swishes & slams pass INSIDE the hoop!
 */
export function drawHoopFront(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  proj: CourtProjection,
  side: -1 | 1,
  hoop: HoopVisualState,
  assets?: AssetStore,
): void {
  const painted = assets?.getHoop();
  if (painted) {
    const g = computePaintedHoopGeom(proj, side, hoop, painted.meta);
    drawDiamondNet(ctx, theme, g, side, hoop, true);

    // Seamless front double-rim arc hugging the painted rim (dynamically bends on dunk/clang!)
    const flexAngle = hoop.rimFlex * 0.22 * (side === 1 ? -1 : 1);
    const pivotX = side === 1 ? g.rimR + 2 * g.sc : g.rimL - 2 * g.sc;
    const pivotY = g.rimY;

    ctx.save();
    ctx.translate(pivotX, pivotY);
    if (Math.abs(flexAngle) > 0.002) ctx.rotate(flexAngle);
    ctx.translate(-pivotX, -pivotY);

    // Lower double-rim reinforcement bar
    ctx.beginPath();
    ctx.ellipse(g.rimCX, g.rimY + 2.2 * g.sc, g.rimRx, g.rimRy, 0, 0.06, Math.PI - 0.06);
    ctx.strokeStyle = 'rgba(30, 11, 4, 0.85)';
    ctx.lineWidth = Math.max(2.4, 3.6 * g.sc);
    ctx.stroke();
    ctx.strokeStyle = '#bf370b';
    ctx.lineWidth = Math.max(1.2, 1.8 * g.sc);
    ctx.stroke();

    // Upper welded orange steel rim front arc
    ctx.beginPath();
    ctx.ellipse(g.rimCX, g.rimY, g.rimRx, g.rimRy, 0, 0.04, Math.PI - 0.04);
    ctx.strokeStyle = 'rgba(24, 9, 4, 0.90)';
    ctx.lineWidth = Math.max(3.2, 4.6 * g.sc);
    ctx.stroke();
    ctx.strokeStyle = theme.rimColor;
    ctx.lineWidth = Math.max(1.8, 2.7 * g.sc);
    ctx.stroke();

    // Metallic sunset specular rim-light
    ctx.beginPath();
    ctx.ellipse(g.rimCX, g.rimY - 0.7 * g.sc, g.rimRx - 1.0 * g.sc, g.rimRy - 0.5 * g.sc, 0, 0.32, Math.PI - 0.52);
    ctx.strokeStyle = 'rgba(255, 226, 170, 0.70)';
    ctx.lineWidth = Math.max(0.8, 1.05 * g.sc);
    ctx.stroke();

    // Welded steel net hooks along underside
    ctx.fillStyle = '#331206';
    for (let i = 0; i < 6; i++) {
      const a = 0.28 + (Math.PI - 0.56) * (i / 5);
      ctx.beginPath();
      ctx.arc(g.rimCX + Math.cos(a) * g.rimRx, g.rimY + Math.sin(a) * g.rimRy + 1.9 * g.sc, 1.3 * g.sc, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // NBA JAM BURNING NET! Blazing flames engulfing the hoop after an ON FIRE / Gamebreaker bucket
    if (hoop.fireTimer > 0) {
      const intensity = Math.min(1, hoop.fireTimer / 1.2);
      const t = performance.now() * 0.012;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = intensity * 0.88;
      const fireGrad = ctx.createRadialGradient(
        g.rimCX,
        g.rimY + 14 * g.sc,
        4 * g.sc,
        g.rimCX,
        g.rimY + 14 * g.sc,
        46 * g.sc,
      );
      fireGrad.addColorStop(0, 'rgba(255, 248, 165, 0.92)');
      fireGrad.addColorStop(0.45, 'rgba(255, 118, 22, 0.65)');
      fireGrad.addColorStop(1, 'rgba(220, 30, 10, 0)');
      ctx.fillStyle = fireGrad;
      ctx.beginPath();
      ctx.arc(g.rimCX, g.rimY + 14 * g.sc, 46 * g.sc, 0, Math.PI * 2);
      ctx.fill();

      // Flickering flame tongues rising around the rim & net!
      for (let i = 0; i < 7; i++) {
        const u = (i - 3) / 3.2;
        const fx = g.rimCX + u * g.rimRx * 1.05 + Math.sin(t * 1.7 + i * 2.1) * 3 * g.sc;
        const baseFY = g.rimY + (8 + Math.abs(u) * 14) * g.sc;
        const fh = (18 + Math.sin(t * 2.4 + i * 1.9) * 9 + (1 - Math.abs(u)) * 10) * g.sc;
        const fw = (7 + (1 - Math.abs(u)) * 4) * g.sc;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 96, 0.88)' : 'rgba(255, 96, 20, 0.85)';
        ctx.beginPath();
        ctx.moveTo(fx - fw, baseFY);
        ctx.quadraticCurveTo(fx - fw * 0.3, baseFY - fh * 0.6, fx, baseFY - fh);
        ctx.quadraticCurveTo(fx + fw * 0.3, baseFY - fh * 0.6, fx + fw, baseFY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    return;
  }

  // Fallback front rim while WebP loads
  const rimX = side * HOOP_X;
  const rimY = RIM_Y - hoop.rimFlex * 0.24;
  const rimCenter = proj.project(rimX, rimY, 0);
  const rimOuter = proj.project(rimX - side * RIM_RADIUS, rimY, 0);
  const rimSpan = Math.abs(rimCenter.x - rimOuter.x) * 2;
  const sc = rimCenter.scale;
  ctx.save();
  ctx.strokeStyle = theme.rimColor;
  ctx.lineWidth = Math.max(3, 5 * sc);
  ctx.beginPath();
  ctx.ellipse(rimCenter.x, rimCenter.y, rimSpan * 0.56, 5.4 * sc, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();
}
