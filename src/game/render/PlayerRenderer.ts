import { CourtTheme, PlayerState } from '../types';
import { AssetStore } from './AssetStore';
import { CourtProjection } from './comicStyle';

const RUN_CYCLE = ['run0', 'run1', 'run2', 'run3'] as const;
const DRIBBLE_CYCLE = ['xov1', 'xov2', 'xov3', 'xov2'] as const;
const DEFENSE_CYCLE = ['def0', 'def1', 'def2', 'def1'] as const;

function actionProgress(p: PlayerState): number {
  if (p.actionDuration <= 0) return 0.5;
  return Math.max(0, Math.min(1, 1 - p.actionTimer / p.actionDuration));
}

/**
 * Returns true when the player's currently rendered hand-painted sprite frame
 * already includes the basketball in their hands, so GameEngine suppresses the
 * separate live basketball to prevent a double-ball overlap.
 */
export function doesPlayerFrameHoldBall(p: PlayerState): boolean {
  if (p.action === 'gather' || p.action === 'pumpFake') return true;
  if (p.action === 'dunk' || p.action === 'oopCatch') {
    if (p.dunkScored) return false;
    return actionProgress(p) < 0.84;
  }
  return false;
}

/**
 * Maps player state + team possession context -> one of the 20 HD atlas frames:
 * - run0..3 : athletic off-ball run cycle
 * - xov0..3 : upright triple-threat, dribble-drive, crossover & first-step burst
 * - def0..3 : perimeter stance, lateral slide, close-out shuffle & vertical block leap
 * - js0..3  : gather dip (ball), high pump fake (ball), apex release, gooseneck landing
 * - dk0..3  : dunk takeoff (ball), cocked aerial (ball), slam extension (ball), landing
 */
function pickFrameName(p: PlayerState, onDefense: boolean): string {
  switch (p.action) {
    case 'dunk':
    case 'oopCatch': {
      if (p.dunkScored) return 'dk3';
      const t = actionProgress(p);
      if (t < 0.18) return 'dk0';
      if (t < 0.54) return 'dk1';
      if (t < 0.84) return 'dk2';
      return 'dk3';
    }
    case 'gather':
      return 'js0';
    case 'pumpFake':
      return 'js1';
    case 'shoot': {
      const t = actionProgress(p);
      return t < 0.62 ? 'js2' : 'js3';
    }
    case 'block':
      return p.y > 0.14 ? 'def3' : 'def2';
    case 'steal':
      return 'def1';
    case 'trick': {
      const t = actionProgress(p);
      if (t < 0.24) return 'xov0';
      if (t < 0.52) return 'def1';
      if (t < 0.78) return 'xov2';
      return 'xov3';
    }
    case 'stumble':
      return 'dk3';
    case 'gbPose':
      return 'dk2';
    case 'celebrate':
      return 'js3';
    case 'pass':
    case 'inbound':
      return 'xov0';
    case 'run':
    case 'idle':
    default: {
      const speed = Math.hypot(p.vx, p.vz);
      if (p.hasBall) {
        if (speed < 0.45) return 'xov0';
        const idx = Math.abs(Math.floor(p.stridePhase * 0.95)) % DRIBBLE_CYCLE.length;
        return DRIBBLE_CYCLE[idx];
      }
      if (onDefense) {
        if (speed < 0.45) return 'def0';
        const idx = Math.abs(Math.floor(p.stridePhase * 1.15)) % DEFENSE_CYCLE.length;
        return DEFENSE_CYCLE[idx];
      }
      if (speed < 0.45) return 'xov0';
      const idx = Math.abs(Math.floor(p.stridePhase * 1.05)) % RUN_CYCLE.length;
      return RUN_CYCLE[idx];
    }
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
  onDefense = false,
): void {
  const ground = proj.project(p.x, 0, p.z);
  const footWorld = proj.project(p.x, p.y, p.z);
  const heightScale = p.profile.height / 2.0;
  const widthScale = 0.96 + (p.profile.build - 1.0) * 0.55;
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

  // 2. Render HD 20-frame hand-painted sprite atlas with grounded arcade motion
  const atlas = assets.getSprite(p.profile.id);
  const frameName = pickFrameName(p, onDefense);
  const meta = assets.getFrameMeta(p.profile.id, frameName);
  const speed = Math.hypot(p.vx, p.vz);
  const runAmt = Math.min(1, speed / 5.5);
  const isDefSlide = onDefense && !p.hasBall && p.y <= 0.04 && (p.action === 'run' || p.action === 'idle');

  // Grounded stride bob (low choppy defensive slide vs natural athletic run)
  const bobY =
    p.y <= 0.04 && (p.action === 'run' || p.action === 'idle')
      ? isDefSlide
        ? Math.abs(Math.sin(p.stridePhase * 1.15)) * (runAmt > 0.15 ? 2.5 : 0.7)
        : Math.abs(Math.sin(p.stridePhase)) * (runAmt > 0.15 ? 6.2 : 1.2)
      : 0;

  let tilt = 0;
  if (p.action === 'dunk' && !p.dunkScored) {
    tilt = 0.09;
  } else if (p.action === 'trick') {
    tilt = 0.07;
  } else if (p.action === 'stumble') {
    tilt = -0.24 + Math.sin(time * 24) * 0.05;
  } else if (p.action === 'run') {
    tilt = isDefSlide ? 0.025 * runAmt : 0.06 * runAmt;
  }

  // Organic squash & stretch
  let sx = p.facing * widthScale;
  let sy = 1.0;
  if (p.action === 'gather') {
    sx *= 1.045;
    sy = 0.945;
  } else if (p.action === 'pumpFake') {
    sx *= 0.98;
    sy = 1.04;
  } else if (p.action === 'stumble') {
    sx *= 1.06;
    sy = 0.93;
  } else if (p.action === 'dunk' || p.action === 'oopCatch' || p.action === 'block') {
    sy = 1.035;
    if (p.dunkStyle === 'spin360' && p.action === 'dunk' && !p.dunkScored) {
      const t = actionProgress(p);
      const spinX = Math.cos(t * Math.PI * 2);
      sx *= Math.abs(spinX) < 0.25 ? (spinX >= 0 ? 0.25 : -0.25) : spinX;
    }
  } else if (p.action === 'trick' && p.trickType === 'spin') {
    const t = actionProgress(p);
    const spinX = Math.cos(t * Math.PI * 2);
    sx *= Math.abs(spinX) < 0.28 ? (spinX >= 0 ? 0.28 : -0.28) : spinX;
  } else if (runAmt > 0.2 && p.action === 'run') {
    const plant = Math.abs(Math.sin(p.stridePhase));
    sy = isDefSlide ? 0.985 + plant * 0.015 : 1.015 - plant * 0.03;
    sx *= isDefSlide ? 1.015 : 1.0 + plant * 0.015;
  }

  const anchorX = footWorld.x;
  const anchorY = footWorld.y - bobY * sc + 4 * sc;

  if (atlas && meta) {
    const atlasScale = 0.86 * sc;
    const drawW = meta.w * atlasScale;
    const drawH = meta.h * atlasScale;
    const ox = -meta.cx * atlasScale;
    const oy = -drawH;

    // Golden-tinted motion afterimage ghosts on explosive dunks & crossover bursts
    const showDunkGhost = p.action === 'dunk' && (frameName === 'dk1' || frameName === 'dk2');
    const showTrickGhost = p.action === 'trick' && (frameName === 'xov2' || frameName === 'xov3');
    if (showDunkGhost || showTrickGhost) {
      const ghostCount = showDunkGhost ? 2 : 1;
      for (let g = ghostCount; g >= 1; g--) {
        ctx.save();
        ctx.globalAlpha = (showDunkGhost ? 0.22 : 0.16) / g;
        ctx.translate(
          anchorX - p.facing * g * 18 * sc,
          anchorY + (showDunkGhost ? g * 10 * sc : 0),
        );
        ctx.scale(sx, sy);
        ctx.rotate(tilt);
        ctx.filter = p.team === 0 ? 'sepia(0.8) saturate(2.4) hue-rotate(-8deg)' : 'sepia(0.7) saturate(2.5) hue-rotate(-38deg)';
        ctx.drawImage(atlas, meta.x, meta.y, meta.w, meta.h, ox, oy, drawW, drawH);
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.scale(sx, sy);
    ctx.rotate(tilt);
    ctx.drawImage(atlas, meta.x, meta.y, meta.w, meta.h, ox, oy, drawW, drawH);
    ctx.restore();
  } else {
    // Clean minimal silhouette fallback only during initial image/manifest fetch
    ctx.save();
    ctx.translate(anchorX, anchorY - 82 * sc);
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
