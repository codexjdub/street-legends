import { CalloutEvent, CourtTheme } from '../types';
import { CourtProjection, VH, VW, drawStarburst, hash } from './comicStyle';

interface Particle {
  active: boolean;
  wx: number;
  wy: number;
  wz: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'ember' | 'dust' | 'spark' | 'star';
}

interface Shockwave {
  active: boolean;
  wx: number;
  wz: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface SkidMark {
  active: boolean;
  wx: number;
  wz: number;
  dir: number;
  life: number;
  maxLife: number;
}

export class EffectsRenderer {
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private skidMarks: SkidMark[] = [];
  private flashTimer = 0;
  private flashColor = '#FFE066';

  constructor() {
    for (let i = 0; i < 160; i++) {
      this.particles.push({
        active: false,
        wx: 0,
        wy: 0,
        wz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 6,
        color: '#F5A623',
        kind: 'ember',
      });
    }
    for (let i = 0; i < 12; i++) {
      this.shockwaves.push({
        active: false,
        wx: 0,
        wz: 0,
        radius: 0.4,
        maxRadius: 3.5,
        life: 0,
        maxLife: 0.55,
        color: '#FFE066',
      });
    }
    for (let i = 0; i < 24; i++) {
      this.skidMarks.push({
        active: false,
        wx: 0,
        wz: 0,
        dir: 1,
        life: 0,
        maxLife: 1.4,
      });
    }
  }

  private spawnParticle(
    wx: number,
    wy: number,
    wz: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    size: number,
    color: string,
    kind: Particle['kind'],
  ): void {
    const slot = this.particles.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.wx = wx;
    slot.wy = wy;
    slot.wz = wz;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.size = size;
    slot.color = color;
    slot.kind = kind;
  }

  emitFireTrail(wx: number, wy: number, wz: number, count = 2, crimson = false): void {
    for (let i = 0; i < count; i++) {
      this.spawnParticle(
        wx + (Math.random() - 0.5) * 0.28,
        wy + (Math.random() - 0.5) * 0.28,
        wz + (Math.random() - 0.5) * 0.2,
        (Math.random() - 0.5) * 1.4,
        0.9 + Math.random() * 1.8,
        (Math.random() - 0.5) * 0.8,
        0.3 + Math.random() * 0.22,
        8 + Math.random() * 8,
        crimson ? (i % 2 === 0 ? '#FF5964' : '#FFE066') : i % 2 === 0 ? '#FFE066' : '#F25F29',
        'ember',
      );
    }
  }

  emitDunkBurst(wx: number, wy: number, wz: number, isGamebreaker: boolean): void {
    this.spawnShockwave(wx, wz, isGamebreaker ? 4.8 : 3.2, isGamebreaker ? '#FFE066' : '#F5A623');
    const n = isGamebreaker ? 26 : 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const sp = 2.6 + Math.random() * 3.8;
      this.spawnParticle(
        wx,
        wy,
        wz,
        Math.cos(a) * sp,
        1.5 + Math.random() * 4.2,
        Math.sin(a) * sp * 0.5,
        0.45 + Math.random() * 0.25,
        isGamebreaker ? 11 : 8,
        i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#FFE066' : '#F25F29',
        i % 3 === 0 ? 'spark' : 'ember',
      );
    }
    this.flashTimer = isGamebreaker ? 0.2 : 0.08;
    this.flashColor = isGamebreaker ? '#FFE066' : '#FFFFFF';
  }

  emitAnkleBreaker(wx: number, wz: number): void {
    this.spawnShockwave(wx, wz, 2.5, '#38BDF8');
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.spawnParticle(
        wx,
        0.2,
        wz,
        Math.cos(a) * (1.5 + Math.random() * 2.2),
        1.2 + Math.random() * 2.2,
        Math.sin(a) * 1.4,
        0.55 + Math.random() * 0.2,
        i % 3 === 0 ? 11 : 10,
        i % 3 === 0 ? '#FFE066' : '#E8E4DC',
        i % 3 === 0 ? 'star' : 'dust',
      );
    }
  }

  emitBlockSwat(wx: number, wy: number, wz: number): void {
    this.spawnShockwave(wx, wz, 2.4, '#E63946');
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      this.spawnParticle(
        wx,
        wy,
        wz,
        Math.cos(a) * 3.8,
        2.0 + Math.random() * 3.0,
        Math.sin(a) * 1.5,
        0.38,
        10,
        i % 2 === 0 ? '#FF5964' : '#FFFFFF',
        'spark',
      );
    }
    this.flashTimer = 0.09;
    this.flashColor = '#FF5964';
  }

  emitSwish(wx: number, wy: number, wz: number): void {
    for (let i = 0; i < 10; i++) {
      this.spawnParticle(
        wx + (Math.random() - 0.5) * 0.4,
        wy,
        wz,
        (Math.random() - 0.5) * 1.6,
        -0.5 + Math.random() * 1.5,
        (Math.random() - 0.5) * 0.6,
        0.35,
        7,
        i % 2 === 0 ? '#FFE066' : '#FFFFFF',
        'star',
      );
    }
  }

  emitGlassShatter(wx: number, wy: number, wz: number): void {
    this.spawnShockwave(wx, wz, 5.2, '#7DD3FC');
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const sp = 2.4 + Math.random() * 4.8;
      this.spawnParticle(
        wx + (Math.random() - 0.5) * 0.3,
        wy + (Math.random() - 0.5) * 0.5,
        wz + (Math.random() - 0.5) * 0.3,
        Math.cos(a) * sp,
        1.2 + Math.random() * 4.5,
        Math.sin(a) * sp * 0.6,
        0.65 + Math.random() * 0.35,
        8 + Math.random() * 6,
        i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#BAE6FD' : '#38BDF8',
        'spark',
      );
    }
    this.flashTimer = 0.22;
    this.flashColor = '#E0F2FE';
  }

  emitShoveImpact(wx: number, wy: number, wz: number): void {
    this.spawnShockwave(wx, wz, 2.2, '#FF5964');
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.spawnParticle(
        wx,
        wy,
        wz,
        Math.cos(a) * (2.2 + Math.random() * 2.5),
        1.4 + Math.random() * 2.2,
        Math.sin(a) * 1.5,
        0.36,
        9,
        i % 2 === 0 ? '#FFE066' : '#FF5964',
        i % 3 === 0 ? 'star' : 'spark',
      );
    }
    this.flashTimer = 0.07;
    this.flashColor = '#FFE066';
  }

  emitSkidMark(wx: number, wz: number, dir: number): void {
    const slot = this.skidMarks.find((m) => !m.active);
    if (!slot) return;
    slot.active = true;
    slot.wx = wx;
    slot.wz = wz;
    slot.dir = dir >= 0 ? 1 : -1;
    slot.life = 1.4;
    slot.maxLife = 1.4;
  }

  emitFootDust(wx: number, wz: number, vx = 0, count = 4): void {
    for (let i = 0; i < count; i++) {
      this.spawnParticle(
        wx + (Math.random() - 0.5) * 0.34,
        0.06,
        wz + (Math.random() - 0.5) * 0.22,
        -vx * 0.16 + (Math.random() - 0.5) * 1.15,
        0.35 + Math.random() * 0.75,
        (Math.random() - 0.5) * 0.55,
        0.26 + Math.random() * 0.16,
        5 + Math.random() * 4.5,
        i % 2 === 0 ? 'rgba(232, 224, 210, 0.72)' : 'rgba(196, 186, 170, 0.62)',
        'dust',
      );
    }
  }

  triggerFlash(color: string, duration = 0.16): void {
    this.flashColor = color;
    this.flashTimer = duration;
  }

  private spawnShockwave(wx: number, wz: number, maxRadius: number, color: string): void {
    const slot = this.shockwaves.find((s) => !s.active);
    if (!slot) return;
    slot.active = true;
    slot.wx = wx;
    slot.wz = wz;
    slot.radius = 0.35;
    slot.maxRadius = maxRadius;
    slot.life = 0.48;
    slot.maxLife = 0.48;
    slot.color = color;
  }

  update(dt: number): void {
    if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - dt);

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.wx += p.vx * dt;
      p.wy += p.vy * dt;
      p.wz += p.vz * dt;
      if (p.kind === 'ember') {
        p.vy += 1.4 * dt;
      } else if (p.kind === 'spark') {
        p.vy -= 9.5 * dt;
      } else if (p.kind === 'dust') {
        p.vx *= Math.pow(0.25, dt);
        p.vz *= Math.pow(0.25, dt);
      }
    }

    for (const s of this.shockwaves) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        continue;
      }
      const p = 1 - s.life / s.maxLife;
      s.radius = 0.35 + (s.maxRadius - 0.35) * (1 - Math.pow(1 - p, 2));
    }

    for (const m of this.skidMarks) {
      if (!m.active) continue;
      m.life -= dt;
      if (m.life <= 0) {
        m.active = false;
      }
    }
  }

  drawGroundEffects(ctx: CanvasRenderingContext2D, proj: CourtProjection, theme: CourtTheme): void {
    // Fading dark rubber sneaker skid marks on asphalt cuts & close-outs
    for (const m of this.skidMarks) {
      if (!m.active) continue;
      const a = Math.max(0, m.life / m.maxLife) * 0.46;
      const p0 = proj.project(m.wx - m.dir * 0.32, 0, m.wz - 0.08);
      const p1 = proj.project(m.wx + m.dir * 0.28, 0, m.wz + 0.14);
      const sc = p0.scale;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#121319';
      ctx.lineCap = 'round';
      ctx.lineWidth = 4.2 * sc;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo((p0.x + p1.x) * 0.5, p0.y + 4 * sc, p1.x, p1.y);
      ctx.stroke();
      ctx.lineWidth = 2.6 * sc;
      ctx.beginPath();
      ctx.moveTo(p0.x - m.dir * 6 * sc, p0.y + 4.5 * sc);
      ctx.quadraticCurveTo((p0.x + p1.x) * 0.5 - m.dir * 4 * sc, p0.y + 8 * sc, p1.x - m.dir * 5 * sc, p1.y + 3.5 * sc);
      ctx.stroke();
      ctx.restore();
    }

    for (const s of this.shockwaves) {
      if (!s.active) continue;
      const a = Math.max(0, s.life / s.maxLife);
      const c = proj.project(s.wx, 0, s.wz);
      const e = proj.project(s.wx + s.radius, 0, s.wz);
      const rx = Math.abs(e.x - c.x);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = theme.inkColor;
      ctx.lineWidth = 10 * c.scale;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx, rx * 0.27, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 5.5 * c.scale;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawSpeedLines(
    ctx: CanvasRenderingContext2D,
    intensity: number,
    dir: number,
    color = 'rgba(255, 224, 120, 0.5)',
  ): void {
    if (intensity <= 0.05) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, intensity);
    ctx.strokeStyle = color;
    for (let i = 0; i < 12; i++) {
      const y = 90 + i * 48;
      const xStart = dir > 0 ? 40 + hash(i) * 180 : VW - 40 - hash(i) * 180;
      const len = 180 + hash(i + 7) * 260;
      ctx.lineWidth = 2.5 + hash(i + 3) * 3.5;
      ctx.beginPath();
      ctx.moveTo(xStart, y);
      ctx.lineTo(xStart + dir * len, y - 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawAlleyOopArc(
    ctx: CanvasRenderingContext2D,
    proj: CourtProjection,
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
    time: number,
  ): void {
    ctx.save();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 10]);
    ctx.lineDashOffset = -time * 40;
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const x = fromX + (toX - fromX) * t;
      const z = fromZ + (toZ - fromZ) * t;
      const y = fromY + (toY - fromY) * t + Math.sin(t * Math.PI) * 2.1;
      const pt = proj.project(x, y, z);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const land = proj.project(toX, 0, toZ);
    ctx.strokeStyle = '#FFE066';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(land.x, land.y, 44 * land.scale, 12 * land.scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawRain(ctx: CanvasRenderingContext2D, time: number): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 224, 255, 0.28)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 82; i++) {
      const rx = (hash(i * 17) * VW - time * 195) % VW;
      const x = rx < 0 ? rx + VW : rx;
      const y = (hash(i * 31) * VH + time * 640) % VH;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 11, y + 30);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.36)';
    ctx.lineWidth = 1.4;
    for (let r = 0; r < 8; r++) {
      const age = (time * 1.6 + r * 0.14) % 1;
      const cx = 130 + r * 145;
      const cy = 500 + (r % 3) * 48;
      ctx.globalAlpha = 1 - age;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 4 + age * 22, 1.5 + age * 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawParticles(ctx: CanvasRenderingContext2D, proj: CourtProjection, theme: CourtTheme): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      const a = Math.max(0, p.life / p.maxLife);
      const pt = proj.project(p.wx, p.wy, p.wz);
      const sz = p.size * pt.scale * (0.45 + 0.55 * a);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(pt.x, pt.y);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = theme.inkColor;
      ctx.lineWidth = 1.8;

      if (p.kind === 'star') {
        ctx.rotate((1 - a) * 5);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const r = i % 2 === 0 ? sz : sz * 0.42;
          if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
          else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'spark') {
        ctx.beginPath();
        ctx.rect(-sz * 0.5, -sz * 0.2, sz * 1.3, sz * 0.4);
        ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.globalAlpha = a * 0.48;
        ctx.beginPath();
        ctx.ellipse(0, 0, sz * 0.95, sz * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawCallout(
    ctx: CanvasRenderingContext2D,
    proj: CourtProjection,
    callout: CalloutEvent | null,
  ): void {
    if (!callout || callout.timer <= 0) return;
    const progress = 1 - callout.timer / callout.duration;
    const popScale = progress < 0.14 ? 0.55 + (progress / 0.14) * 0.58 : progress < 0.26 ? 1.13 - ((progress - 0.14) / 0.12) * 0.13 : 1.0;
    const alpha = callout.timer < 0.22 ? callout.timer / 0.22 : 1;

    let sx = VW * 0.5;
    let sy = 165;
    if (callout.worldX !== undefined && callout.worldZ !== undefined) {
      const pt = proj.project(callout.worldX, (callout.worldY ?? 2.8) + progress * 0.7, callout.worldZ);
      sx = Math.max(210, Math.min(VW - 210, pt.x));
      sy = Math.max(135, Math.min(340, pt.y - 30));
    }

    const bg =
      callout.tone === 'gold'
        ? '#F5A623'
        : callout.tone === 'crimson'
          ? '#E63946'
          : callout.tone === 'ice'
            ? '#38BDF8'
            : '#F6F3EB';
    const textCol = callout.tone === 'chalk' ? '#0D0E14' : '#FFFDF8';

    drawStarburst(
      ctx,
      sx,
      sy,
      callout.title.length > 13 ? 114 : 92,
      callout.title.length > 13 ? 72 : 58,
      12,
      callout.title,
      callout.subtitle,
      bg,
      '#0D0E14',
      textCol,
      alpha,
      popScale,
    );
  }

  drawFlash(ctx: CanvasRenderingContext2D): void {
    if (this.flashTimer <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(0.45, this.flashTimer * 2.5);
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
  }
}
