import {
  BACKBOARD_X,
  CourtTheme,
  HOOP_X,
  HoopVisualState,
  RIM_RADIUS,
  RIM_Y,
} from '../types';
import { AssetStore } from './AssetStore';
import { CourtProjection, HalftonePatterns, VH, VW } from './comicStyle';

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

    // Subtle pulsing floodlight bloom flares aligned to the painted light towers
    const flareAlpha = (theme.hasSkyscrapers ? 0.2 : 0.14) + Math.sin(time * 2.1) * 0.025 + crowdHype * 0.06;
    const flares: Array<[number, number, number]> = [
      [-515, -295, 115],
      [0, -280, 128],
      [505, -295, 115],
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [fx, fy, fr] of flares) {
      const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, fr);
      if (theme.hasSkyscrapers) {
        g.addColorStop(0, `rgba(218, 240, 255, ${flareAlpha})`);
        g.addColorStop(0.5, `rgba(96, 175, 245, ${flareAlpha * 0.35})`);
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
    // Clean gradient fallback while painted JPEG streams in
    const sky = ctx.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.55, theme.skyHorizon);
    sky.addColorStop(0.56, theme.courtBase);
    sky.addColorStop(1, theme.courtShade);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VW, VH);
  }
  ctx.restore();

  // Subtle hype vignette when dunking / Gamebreaker!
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
 * Gritty shaded cylindrical steel stanchion, diagonal brace, frosted glass
 * backboard with sheen reflection, rear rim half, and rear net strands.
 */
export function drawHoopBack(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  proj: CourtProjection,
  side: -1 | 1,
  hoop: HoopVisualState,
): void {
  const poleX = side * (BACKBOARD_X + 1.05);
  const bbX = side * BACKBOARD_X;
  const rimX = side * HOOP_X;
  const rimY = RIM_Y - hoop.rimFlex * 0.24;
  const shakeX = hoop.backboardShake * side;

  const base = proj.project(poleX, 0, 0);
  const knee = proj.project(poleX, 3.85, 0);
  const armEnd = proj.project(bbX + shakeX, 3.85, 0);
  const braceStart = proj.project(poleX, 3.15, 0);
  const braceEnd = proj.project(bbX + shakeX + side * 0.25, 3.85, 0);
  const bbCenter = proj.project(bbX + shakeX, RIM_Y + 0.42, 0);
  const rimCenter = proj.project(rimX, rimY, 0);
  const rimOuter = proj.project(rimX - side * RIM_RADIUS, rimY, 0);
  const rimSpan = Math.abs(rimCenter.x - rimOuter.x) * 2;
  const sc = rimCenter.scale;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft grounded asphalt shadow for the stanchion base
  ctx.fillStyle = 'rgba(8, 8, 12, 0.5)';
  ctx.beginPath();
  ctx.ellipse(base.x - side * 14 * sc, base.y + 2 * sc, 36 * sc, 9 * sc, 0, 0, Math.PI * 2);
  ctx.fill();

  // Steel stanchion silhouette outline
  ctx.strokeStyle = 'rgba(10, 11, 15, 0.92)';
  ctx.lineWidth = 21 * sc;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(knee.x, knee.y);
  ctx.lineTo(armEnd.x, armEnd.y);
  ctx.stroke();

  // Cylindrical shaded steel fill
  ctx.strokeStyle = theme.stanchionColor;
  ctx.lineWidth = 14.5 * sc;
  ctx.stroke();

  // Metallic specular edge highlight along upper/facing side
  ctx.strokeStyle = 'rgba(235, 242, 255, 0.34)';
  ctx.lineWidth = 3.2 * sc;
  ctx.beginPath();
  ctx.moveTo(base.x - side * 4 * sc, base.y);
  ctx.lineTo(knee.x - side * 4 * sc, knee.y - 2 * sc);
  ctx.lineTo(armEnd.x, armEnd.y - 4 * sc);
  ctx.stroke();

  // Diagonal structural brace strut
  ctx.strokeStyle = 'rgba(12, 13, 18, 0.85)';
  ctx.lineWidth = 9 * sc;
  ctx.beginPath();
  ctx.moveTo(braceStart.x, braceStart.y);
  ctx.lineTo(braceEnd.x, braceEnd.y);
  ctx.stroke();
  ctx.strokeStyle = theme.stanchionColor;
  ctx.lineWidth = 5 * sc;
  ctx.stroke();

  // Heavy weathered safety pad sleeve at pole base
  const padTop = proj.project(poleX, 1.95, 0);
  const padW = 28 * sc;
  const padGrad = ctx.createLinearGradient(base.x - padW * 0.5, 0, base.x + padW * 0.5, 0);
  padGrad.addColorStop(0, '#101218');
  padGrad.addColorStop(0.38, theme.padColor);
  padGrad.addColorStop(0.62, '#313643');
  padGrad.addColorStop(1, '#0C0D12');
  ctx.fillStyle = padGrad;
  ctx.beginPath();
  ctx.roundRect(base.x - padW * 0.5, padTop.y, padW, base.y - padTop.y + 4 * sc, 4 * sc);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8, 9, 13, 0.9)';
  ctx.lineWidth = 2.6 * sc;
  ctx.stroke();

  // Riveted backboard mount plate
  const plateW = 12 * sc;
  const plateH = 26 * sc;
  ctx.fillStyle = '#262A34';
  ctx.fillRect(bbCenter.x + side * 4 * sc - plateW * 0.5, rimCenter.y - plateH * 0.4, plateW, plateH);

  // Translucent frosted tempered-glass backboard
  const bbW = 15 * sc;
  const bbH = 114 * sc;
  const bx0 = bbCenter.x - bbW * 0.5;
  const by0 = bbCenter.y - bbH * 0.5;
  const bbGrad = ctx.createLinearGradient(bx0, by0, bx0 + bbW, by0 + bbH);
  bbGrad.addColorStop(0, theme.hasSkyscrapers ? 'rgba(210, 236, 255, 0.52)' : 'rgba(255, 248, 236, 0.68)');
  bbGrad.addColorStop(0.45, 'rgba(205, 224, 240, 0.34)');
  bbGrad.addColorStop(1, 'rgba(180, 200, 218, 0.52)');
  ctx.fillStyle = bbGrad;
  ctx.fillRect(bx0, by0, bbW, bbH);

  // Aluminum outer frame + crisp white perimeter line + red shooter's square
  ctx.strokeStyle = '#E8EDF2';
  ctx.lineWidth = 3.2 * sc;
  ctx.strokeRect(bx0, by0, bbW, bbH);
  ctx.strokeStyle = 'rgba(12, 13, 18, 0.85)';
  ctx.lineWidth = 1.6 * sc;
  ctx.strokeRect(bx0 - 1, by0 - 1, bbW + 2, bbH + 2);
  ctx.strokeStyle = '#E63946';
  ctx.lineWidth = 2.6 * sc;
  ctx.strokeRect(bbCenter.x - bbW * 0.3, bbCenter.y - 4 * sc, bbW * 0.6, 38 * sc);

  // Rear net strands (chain-link metallic gray or weathered nylon cream)
  const flare = Math.abs(hoop.netWave) * 14 * sc;
  const swing = hoop.netWave * hoop.netDir * 10 * sc;
  const netColor = theme.netType === 'chain' ? 'rgba(198, 206, 218, 0.72)' : 'rgba(244, 240, 230, 0.74)';
  ctx.strokeStyle = netColor;
  ctx.lineWidth = Math.max(1.5, 2.0 * sc);
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const tx = rimCenter.x + (t - 0.5) * rimSpan * 0.92;
    const bx = rimCenter.x + (t - 0.5) * rimSpan * 0.52 + (t - 0.5) * flare + swing;
    ctx.beginPath();
    ctx.moveTo(tx, rimCenter.y + 1 * sc);
    ctx.lineTo(bx, rimCenter.y + 40 * sc);
    ctx.stroke();
  }

  // Rear half of steel breakaway rim
  ctx.strokeStyle = '#4E1A08';
  ctx.lineWidth = Math.max(5, 8.5 * sc);
  ctx.beginPath();
  ctx.ellipse(rimCenter.x, rimCenter.y, rimSpan * 0.56, 5.2 * sc, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = theme.rimColor;
  ctx.lineWidth = Math.max(3, 5 * sc);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the front half of the steel breakaway rim and crosshatch chain/nylon net
 * AFTER players & ball so swishes and slams pass visually INSIDE the hoop.
 */
export function drawHoopFront(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  proj: CourtProjection,
  side: -1 | 1,
  hoop: HoopVisualState,
): void {
  const rimX = side * HOOP_X;
  const rimY = RIM_Y - hoop.rimFlex * 0.24;
  const rimCenter = proj.project(rimX, rimY, 0);
  const rimOuter = proj.project(rimX - side * RIM_RADIUS, rimY, 0);
  const rimSpan = Math.abs(rimCenter.x - rimOuter.x) * 2;
  const sc = rimCenter.scale;
  const flare = Math.abs(hoop.netWave) * 16 * sc;
  const swing = hoop.netWave * hoop.netDir * 12 * sc;
  const netH = 40 * sc;

  ctx.save();
  ctx.lineCap = 'round';

  const isChain = theme.netType === 'chain';
  ctx.strokeStyle = isChain ? 'rgba(218, 224, 234, 0.92)' : 'rgba(248, 244, 236, 0.92)';
  ctx.lineWidth = Math.max(1.5, (isChain ? 2.1 : 2.3) * sc);
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const tx = rimCenter.x + (t - 0.5) * rimSpan * 0.96;
    const bx = rimCenter.x + (t - 0.5) * rimSpan * 0.54 + (t - 0.5) * flare + swing;
    ctx.beginPath();
    ctx.moveTo(tx, rimCenter.y + 2 * sc);
    ctx.lineTo(bx, rimCenter.y + netH);
    ctx.stroke();

    if (i < 5) {
      const ntx = rimCenter.x + ((i + 1) / 5 - 0.5) * rimSpan * 0.96;
      const mx = (tx + bx) * 0.5;
      const my = rimCenter.y + netH * 0.5;
      const nbx = rimCenter.x + (((i + 1) / 5) - 0.5) * rimSpan * 0.54 + (((i + 1) / 5) - 0.5) * flare + swing;
      const nmx = (ntx + nbx) * 0.5;
      ctx.beginPath();
      ctx.moveTo(tx, rimCenter.y + 6 * sc);
      ctx.lineTo(nmx, my);
      ctx.moveTo(ntx, rimCenter.y + 6 * sc);
      ctx.lineTo(mx, my);
      ctx.stroke();

      // Extra metallic sheen glint links on chain nets
      if (isChain) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.fillRect((tx + nmx) * 0.5 - 1, rimCenter.y + 13 * sc, 2.2 * sc, 2.2 * sc);
      }
    }
  }

  // Front breakaway rim steel cylinder with top highlight
  ctx.strokeStyle = '#381205';
  ctx.lineWidth = Math.max(5.5, 9.2 * sc);
  ctx.beginPath();
  ctx.ellipse(rimCenter.x, rimCenter.y, rimSpan * 0.56, 5.6 * sc, 0, 0, Math.PI);
  ctx.stroke();
  ctx.strokeStyle = theme.rimColor;
  ctx.lineWidth = Math.max(3, 5.4 * sc);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 218, 165, 0.65)';
  ctx.lineWidth = Math.max(1.2, 1.8 * sc);
  ctx.beginPath();
  ctx.ellipse(rimCenter.x, rimCenter.y - 1.2 * sc, rimSpan * 0.54, 4.8 * sc, 0, 0.15, Math.PI - 0.15);
  ctx.stroke();

  ctx.restore();
}
