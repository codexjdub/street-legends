import { CourtTheme, PlayerState } from '../types';
import { AssetStore } from './AssetStore';
import { CourtProjection } from './comicStyle';

const FRAME_W = 256;
const FRAME_H = 320;

/**
 * Maps PlayerAction -> 6-frame horizontal sprite strip index:
 * 0 = run / dribble stride
 * 1 = low crossover / trick / gather / steal
 * 2 = jump shot release / celebrate
 * 3 = soaring one-handed dunk / alley-oop
 * 4 = leaping two-hand block / contest
 * 5 = falling ankle-broken stumble
 */
function pickFrameIndex(p: PlayerState): number {
  switch (p.action) {
    case 'trick':
    case 'pumpFake':
    case 'gather':
    case 'steal':
      return 1;
    case 'shoot':
    case 'celebrate':
    case 'gbPose':
      return 2;
    case 'dunk':
    case 'oopCatch':
      return 3;
    case 'block':
      return 4;
    case 'stumble':
      return 5;
    case 'pass':
    case 'inbound':
    case 'run':
    case 'idle':
    default:
      return 0;
  }
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  proj: CourtProjection,
  p: PlayerState,
  time: number,
  isTeamOnFire: boolean,
  assets: AssetStore,
): void {
  const ground = proj.project(p.x, 0, p.z);
  const footWorld = proj.project(p.x, p.y, p.z);
  const heightScale = p.profile.height / 2.0;
  const widthScale = 0.96 + (p.profile.build - 1.0) * 0.6;
  const sc = footWorld.scale * heightScale;
  const ink = theme.inkColor;

  // 1. Grounded soft asphalt shadow + active player selection ring
  const airFactor = Math.max(0.45, 1 - p.y * 0.14);
  ctx.save();
  const shadowGrad = ctx.createRadialGradient(
    ground.x,
    ground.y,
    4 * ground.scale,
    ground.x,
    ground.y,
    44 * ground.scale * airFactor,
  );
  shadowGrad.addColorStop(0, 'rgba(6, 7, 10, 0.58)');
  shadowGrad.addColorStop(1, 'rgba(6, 7, 10, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(
    ground.x,
    ground.y,
    46 * ground.scale * airFactor,
    13 * ground.scale * airFactor,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  if (p.isUserControlled) {
    const ringCol = p.team === 0 ? '#F5A623' : '#38BDF8';
    const pulse = 1 + Math.sin(time * 8) * 0.045;
    ctx.strokeStyle = 'rgba(8, 9, 12, 0.85)';
    ctx.lineWidth = 7.5 * ground.scale;
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, 48 * ground.scale * pulse, 13.5 * ground.scale * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 3.8 * ground.scale;
    ctx.stroke();
  }

  if (p.isPassTarget) {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3.2 * ground.scale;
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, 42 * ground.scale, 11.5 * ground.scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Gamebreaker golden fire aura behind active player
  if (p.inGamebreakerAura || (isTeamOnFire && p.hasBall)) {
    const aura = ctx.createRadialGradient(
      footWorld.x,
      footWorld.y - 84 * sc,
      8 * sc,
      footWorld.x,
      footWorld.y - 84 * sc,
      98 * sc,
    );
    aura.addColorStop(0, p.team === 0 ? 'rgba(255, 224, 110, 0.56)' : 'rgba(255, 115, 115, 0.52)');
    aura.addColorStop(0.5, 'rgba(245, 120, 28, 0.28)');
    aura.addColorStop(1, 'rgba(245, 70, 10, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(footWorld.x, footWorld.y - 84 * sc, 98 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 2. Render illustrated 6-frame sprite strip with expressive arcade juice!
  const strip = assets.getSprite(p.profile.id);
  const frameIdx = pickFrameIndex(p);
  const speed = Math.hypot(p.vx, p.vz);
  const runAmt = Math.min(1, speed / 5.5);

  const bobY =
    p.y <= 0.04 && (p.action === 'run' || p.action === 'idle')
      ? Math.abs(Math.sin(p.stridePhase)) * (runAmt > 0.15 ? 9 : 2.5)
      : 0;
  const tilt =
    p.action === 'dunk'
      ? 0.12
      : p.action === 'run'
        ? 0.08 * runAmt
        : p.action === 'trick'
          ? 0.1
          : p.action === 'stumble'
            ? -0.06
            : 0;

  // Squash & stretch for explosive arcade feel
  let sx = p.facing * widthScale;
  let sy = 1.0;
  if (p.action === 'gather' || p.action === 'pumpFake') {
    sx *= 1.06;
    sy = 0.92;
  } else if (p.action === 'dunk' || p.action === 'oopCatch' || p.action === 'block') {
    sy = 1.04;
    if (p.dunkStyle === 'spin360' && p.action === 'dunk') {
      const t = p.actionDuration > 0 ? 1 - p.actionTimer / p.actionDuration : 0;
      const spinX = Math.cos(t * Math.PI * 2);
      sx *= Math.abs(spinX) < 0.25 ? (spinX >= 0 ? 0.25 : -0.25) : spinX;
    }
  } else if (p.action === 'trick' && p.trickType === 'spin') {
    const t = p.actionDuration > 0 ? 1 - p.actionTimer / p.actionDuration : 0;
    const spinX = Math.cos(t * Math.PI * 2);
    sx *= Math.abs(spinX) < 0.28 ? (spinX >= 0 ? 0.28 : -0.28) : spinX;
  } else if (runAmt > 0.2 && p.action === 'run') {
    sy = 1.0 + Math.sin(p.stridePhase * 2) * 0.025;
  }

  const drawW = 148 * sc;
  const drawH = 185 * sc;
  const anchorX = footWorld.x;
  const anchorY = footWorld.y - bobY * sc + 10 * sc;

  if (strip) {
    // Translucent motion-ghost trail on dunks & explosive crossovers!
    if (p.action === 'dunk' || p.action === 'trick') {
      const ghostCount = p.action === 'dunk' ? 2 : 1;
      for (let g = ghostCount; g >= 1; g--) {
        ctx.save();
        ctx.globalAlpha = 0.16 / g;
        ctx.translate(anchorX - p.facing * g * 18 * sc, anchorY + (p.action === 'dunk' ? g * 12 * sc : 0));
        ctx.scale(sx, sy);
        ctx.rotate(tilt);
        ctx.drawImage(strip, frameIdx * FRAME_W, 0, FRAME_W, FRAME_H, -drawW * 0.5, -drawH, drawW, drawH);
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.scale(sx, sy);
    ctx.rotate(tilt);
    ctx.drawImage(strip, frameIdx * FRAME_W, 0, FRAME_W, FRAME_H, -drawW * 0.5, -drawH, drawW, drawH);
    ctx.restore();
  } else {
    // Clean minimal silhouette fallback only during initial image fetch
    ctx.save();
    ctx.translate(anchorX, anchorY - drawH * 0.45);
    ctx.fillStyle = p.profile.jerseyPrimary;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-22 * sc, -58 * sc, 44 * sc, 110 * sc, 14 * sc);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 3. Sleek floating name badge above user-controlled player
  if (p.isUserControlled) {
    const tagY = footWorld.y - 196 * sc;
    ctx.save();
    ctx.font = '800 12px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = `${p.profile.name} #${p.profile.number}`;
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(10, 11, 15, 0.9)';
    ctx.fillRect(footWorld.x - tw * 0.5 + 2, tagY - 8, tw, 19);
    ctx.fillStyle = p.team === 0 ? '#F5A623' : '#38BDF8';
    ctx.fillRect(footWorld.x - tw * 0.5, tagY - 10, tw, 19);
    ctx.strokeStyle = '#0D0E14';
    ctx.lineWidth = 2;
    ctx.strokeRect(footWorld.x - tw * 0.5, tagY - 10, tw, 19);
    ctx.fillStyle = '#0D0E14';
    ctx.fillText(label, footWorld.x, tagY - 0.5);
    ctx.restore();
  }
}
