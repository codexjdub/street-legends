import { HALF_WIDTH } from '../types';

export const VW = 1280;
export const VH = 720;

export interface ProjectedPoint {
  x: number;
  y: number;
  scale: number;
}

export class CourtProjection {
  camX = 0;
  camZoom = 1.0;
  camFocusY = 0; // slight vertical follow on high-flying dunks
  shakeX = 0;
  shakeY = 0;

  depthScale(z: number): number {
    const nz = Math.max(-0.2, Math.min(1.25, (z + HALF_WIDTH) / (HALF_WIDTH * 2)));
    return 0.72 + nz * 0.4;
  }

  floorY(z: number): number {
    const nz = (z + HALF_WIDTH) / (HALF_WIDTH * 2);
    const curved = nz * (0.84 + 0.16 * nz);
    return 430 + curved * 246;
  }

  project(wx: number, wy: number, wz: number): ProjectedPoint {
    const ds = this.depthScale(wz);
    const pxPerMeterX = 58 * ds;
    const pxPerMeterY = 66 * ds;
    const baseScreenX = VW * 0.5 + (wx - this.camX) * pxPerMeterX;
    const baseScreenY = this.floorY(wz) - wy * pxPerMeterY;

    // Apply zoom & vertical tilt around the court center action anchor
    const anchorX = VW * 0.5;
    const anchorY = 475 - this.camFocusY * 22;
    return {
      x: anchorX + (baseScreenX - anchorX) * this.camZoom + this.shakeX,
      y: anchorY + (baseScreenY - anchorY) * this.camZoom + this.shakeY,
      scale: ds * this.camZoom,
    };
  }
}

export interface HalftonePatterns {
  dark: CanvasPattern | null;
  gold: CanvasPattern | null;
  crimson: CanvasPattern | null;
  cyan: CanvasPattern | null;
}

export function createHalftonePatterns(ctx: CanvasRenderingContext2D): HalftonePatterns {
  const make = (size: number, color: string, r1: number, r2: number): CanvasPattern | null => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    if (!g) return null;
    g.fillStyle = color;
    g.beginPath();
    g.arc(size * 0.25, size * 0.25, r1, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(size * 0.75, size * 0.75, r2, 0, Math.PI * 2);
    g.fill();
    return ctx.createPattern(c, 'repeat');
  };

  return {
    dark: make(14, 'rgba(13, 14, 20, 0.24)', 2.1, 1.8),
    gold: make(12, 'rgba(255, 214, 120, 0.16)', 1.6, 1.5),
    crimson: make(14, 'rgba(230, 57, 70, 0.22)', 2.0, 1.6),
    cyan: make(14, 'rgba(56, 189, 248, 0.16)', 1.6, 1.4),
  };
}

export function drawTaperedLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w1: number,
  w2: number,
  fill: string,
  inkColor: string,
  strokeW: number,
  highlightColor?: string,
  sleeveFill?: string,
): void {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const r1 = w1 * 0.5;
  const r2 = w2 * 0.5;

  ctx.beginPath();
  ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
  ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
  ctx.arc(x2, y2, r2, ang + Math.PI * 0.5, ang - Math.PI * 0.5, true);
  ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
  ctx.arc(x1, y1, r1, ang - Math.PI * 0.5, ang + Math.PI * 0.5, true);
  ctx.closePath();

  ctx.fillStyle = sleeveFill || fill;
  ctx.fill();

  if (highlightColor) {
    ctx.save();
    ctx.strokeStyle = highlightColor;
    ctx.lineWidth = Math.max(1.2, strokeW * 0.6);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1 - nx * (r1 * 0.55), y1 - ny * (r1 * 0.55));
    ctx.lineTo(x2 - nx * (r2 * 0.55), y2 - ny * (r2 * 0.55));
    ctx.stroke();
    ctx.restore();
  }

  if (strokeW > 0) {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeW;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

export function drawSneaker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  primary: string,
  accent: string,
  sole: string,
  inkColor: string,
  strokeW: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Sole
  ctx.fillStyle = sole;
  ctx.beginPath();
  ctx.moveTo(-10, 4);
  ctx.lineTo(18, 4);
  ctx.lineTo(19, 9);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();

  // High-top upper
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(-10, -8);
  ctx.lineTo(3, -8);
  ctx.lineTo(6, -1);
  ctx.lineTo(17, 1);
  ctx.lineTo(18, 5);
  ctx.lineTo(-10, 5);
  ctx.closePath();
  ctx.fill();

  // Accent stripe
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(-6, 1);
  ctx.lineTo(12, -1);
  ctx.lineTo(11, 2.5);
  ctx.lineTo(-7, 3.8);
  ctx.closePath();
  ctx.fill();

  if (strokeW > 0) {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeW;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -8);
    ctx.lineTo(3, -8);
    ctx.lineTo(6, -1);
    ctx.lineTo(17, 1);
    ctx.lineTo(19, 9);
    ctx.lineTo(-10, 9);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawComicBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  spin: number,
  isFire: boolean,
  inkColor = '#0D0E14',
): void {
  ctx.save();
  ctx.translate(x, y);

  if (isFire) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 2.5);
    g.addColorStop(0, 'rgba(255, 224, 110, 0.85)');
    g.addColorStop(0.5, 'rgba(245, 110, 25, 0.5)');
    g.addColorStop(1, 'rgba(245, 70, 10, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.rotate(spin);

  // Orange leather base + cel shadow crescent
  ctx.fillStyle = '#E86A22';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(120, 36, 8, 0.35)';
  ctx.beginPath();
  ctx.arc(r * 0.18, r * 0.2, r * 0.84, 0, Math.PI * 2);
  ctx.fill();

  // Clip crisp cel highlight
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#F58529';
  ctx.beginPath();
  ctx.arc(-r * 0.15, -r * 0.18, r * 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 232, 165, 0.58)';
  ctx.beginPath();
  ctx.arc(-r * 0.3, -r * 0.32, r * 0.36, 0, Math.PI * 2);
  ctx.fill();

  // Rubber seams
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = Math.max(1.6, r * 0.15);
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.48, r, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Crisp outer comic ink border
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = Math.max(2.0, r * 0.19);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

export function drawStarburst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  title: string,
  subtitle: string,
  bgColor: string,
  inkColor: string,
  textColor: string,
  alpha = 1,
  scale = 1,
  tilt = -0.07,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.rotate(tilt);

  // Offset comic drop shadow
  const buildPath = (ox: number, oy: number) => {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * Math.PI * 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = ox + Math.cos(a) * r * 1.48;
      const py = oy + Math.sin(a) * r * 0.72;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  buildPath(6, 7);
  ctx.fillStyle = inkColor;
  ctx.fill();

  buildPath(0, 0);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 4.5;
  ctx.lineJoin = 'miter';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 32px "Bangers", "Bebas Neue", Impact, sans-serif';
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 6.5;
  ctx.lineJoin = 'round';
  const titleY = subtitle ? -8 : 0;
  ctx.strokeText(title, 0, titleY);
  ctx.fillStyle = textColor;
  ctx.fillText(title, 0, titleY);

  if (subtitle) {
    ctx.font = '800 15px "Space Grotesk", system-ui, sans-serif';
    ctx.fillStyle = '#0D0E14';
    ctx.fillText(subtitle, 0, 17);
  }

  ctx.restore();
}

export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
