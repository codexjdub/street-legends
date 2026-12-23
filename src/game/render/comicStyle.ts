import { HALF_WIDTH } from '../types';

export const VW = 1280;
export const VH = 720;

export interface ProjectedPoint {
  x: number;
  y: number;
  scale: number;
}

/**
 * Calibrated 2.5D side-broadcast projection aligned directly to the
 * painted court trapezoid in /public/assets/courts/{rucker,venice,rooftop}.jpg:
 * - Far sideline (z = -7): y ≈ 448, spans x ≈ 212..1068
 * - Centerline   (z =  0): y ≈ 556, spans x ≈ 115..1165
 * - Near sideline(z = +7): y ≈ 696, spans x ≈  14..1266
 */
export class CourtProjection {
  camX = 0; // world meters pan clamped inside overscan
  camZoom = 1.38;
  camFocusY = 0;
  shakeX = 0;
  shakeY = 0;

  depthScale(z: number): number {
    const nz = Math.max(-0.15, Math.min(1.2, (z + HALF_WIDTH) / (HALF_WIDTH * 2)));
    return 0.72 + nz * 0.38;
  }

  floorY(z: number): number {
    const nz = (z + HALF_WIDTH) / (HALF_WIDTH * 2);
    const curved = nz * (0.82 + 0.18 * nz);
    return 448 + curved * 248;
  }

  pxPerMeterX(z: number): number {
    const nz = (z + HALF_WIDTH) / (HALF_WIDTH * 2);
    return 35.6 + nz * 16.5; // 35.6 at far, ~43.85 at z=0, 52.1 at near
  }

  /** Computes background transform offset strictly clamped to overscan so no empty edge ever shows. */
  getClampedOffsets(): { offX: number; offY: number } {
    const zoom = Math.max(1.04, this.camZoom);
    const maxPanX = VW * (zoom - 1) * 0.495;
    const rawOffX = -this.camX * 52 + this.shakeX;
    const offX = Math.max(-maxPanX, Math.min(maxPanX, rawOffX));

    // Keep the near sideline anchored cleanly near screen bottom while zooming ~1.4x closer!
    const maxPanY = VH * (zoom - 1) * 0.495;
    const floorBiasY = -(zoom - 1.04) * 285;
    const rawOffY = floorBiasY + this.camFocusY * 42 + this.shakeY;
    const offY = Math.max(-maxPanY, Math.min(maxPanY, rawOffY));
    return { offX, offY };
  }

  project(wx: number, wy: number, wz: number): ProjectedPoint {
    const ds = this.depthScale(wz);
    const zoom = Math.max(1.04, this.camZoom);
    const baseScreenX = VW * 0.5 + wx * this.pxPerMeterX(wz);
    const baseScreenY = this.floorY(wz) - wy * 68 * ds;

    const { offX, offY } = this.getClampedOffsets();
    return {
      x: VW * 0.5 + (baseScreenX - VW * 0.5) * zoom + offX,
      y: VH * 0.5 + (baseScreenY - VH * 0.5) * zoom + offY,
      scale: ds * zoom,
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
    dark: make(14, 'rgba(13, 14, 20, 0.22)', 2.0, 1.7),
    gold: make(12, 'rgba(255, 214, 120, 0.14)', 1.5, 1.4),
    crimson: make(14, 'rgba(230, 57, 70, 0.2)', 1.9, 1.6),
    cyan: make(14, 'rgba(56, 189, 248, 0.15)', 1.5, 1.3),
  };
}

export function drawComicBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  spin: number,
  isFire: boolean,
  inkColor = '#0D0E14',
  squashX = 1,
  squashY = 1,
): void {
  ctx.save();
  ctx.translate(x, y);

  if (isFire) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 2.8);
    g.addColorStop(0, 'rgba(255, 232, 130, 0.9)');
    g.addColorStop(0.45, 'rgba(245, 120, 28, 0.55)');
    g.addColorStop(1, 'rgba(245, 70, 10, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.scale(squashX, squashY);
  ctx.rotate(spin);

  // Rich painted leather sphere gradient
  const grad = ctx.createRadialGradient(-r * 0.34, -r * 0.34, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#FFB35C');
  grad.addColorStop(0.4, '#DE641D');
  grad.addColorStop(0.84, '#9B380E');
  grad.addColorStop(1, '#581E06');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  // Rubber basketball ribs
  ctx.strokeStyle = 'rgba(18, 12, 10, 0.92)';
  ctx.lineWidth = Math.max(1.4, r * 0.12);
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.45, r, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(0, r);
  ctx.stroke();
  ctx.restore();

  // Subtle painted specular highlight sheen
  ctx.rotate(-spin);
  ctx.fillStyle = 'rgba(255, 240, 210, 0.34)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.32, -r * 0.34, r * 0.28, r * 0.14, -0.65, 0, Math.PI * 2);
  ctx.fill();

  // Crisp subtle ink rim
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = Math.max(1.6, r * 0.14);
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
  tilt = -0.06,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.rotate(tilt);

  const buildPath = (ox: number, oy: number) => {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * Math.PI * 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = ox + Math.cos(a) * r * 1.48;
      const py = oy + Math.sin(a) * r * 0.68;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  buildPath(5, 6);
  ctx.fillStyle = inkColor;
  ctx.fill();

  buildPath(0, 0);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 4;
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
    ctx.font = '800 14px "Space Grotesk", system-ui, sans-serif';
    ctx.fillStyle = '#0D0E14';
    ctx.fillText(subtitle, 0, 17);
  }

  ctx.restore();
}

export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
