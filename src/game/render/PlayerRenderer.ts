import { CourtTheme, PlayerState } from '../types';
import { AssetStore, ClipName } from './AssetStore';
import { CourtProjection } from './comicStyle';

function actionProgress(p: PlayerState): number {
  if (p.actionDuration <= 0) return 0.5;
  return Math.max(0, Math.min(1, 1 - p.actionTimer / p.actionDuration));
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

interface ResolvedClipFrame {
  clip: ClipName;
  frame: number;
}

/**
 * Maps player state + movement speed + possession context -> continuous high-FPS
 * frame index inside the 116-frame 3D-mocap cel-shaded atlas.
 */
function pickClipAndFrame(
  p: PlayerState,
  time: number,
  onDefense: boolean,
  assets: AssetStore,
): ResolvedClipFrame {
  const countOf = (c: ClipName, fallback: number): number => assets.getClipMeta(c)?.count ?? fallback;

  switch (p.action) {
    case 'dunk':
    case 'oopCatch': {
      const n = countOf('dk', 16);
      const t = p.dunkScored ? Math.max(0.76, actionProgress(p)) : actionProgress(p);
      return { clip: 'dk', frame: Math.round(clamp(t, 0, 1) * (n - 1)) };
    }
    case 'gather': {
      const t = clamp(p.shotCharge, 0, 1);
      return { clip: 'js', frame: Math.round(t * 6) };
    }
    case 'pumpFake': {
      const t = actionProgress(p);
      const lift = Math.sin(t * Math.PI);
      return { clip: 'js', frame: Math.round(2 + lift * 4.5) };
    }
    case 'shoot': {
      const n = countOf('js', 16);
      const t = actionProgress(p);
      return { clip: 'js', frame: Math.round(6 + clamp(t, 0, 1) * (n - 7)) };
    }
    case 'block': {
      const n = countOf('blk', 10);
      const t = actionProgress(p);
      return { clip: 'blk', frame: Math.round(clamp(t, 0, 1) * (n - 1)) };
    }
    case 'steal':
    case 'shove': {
      const n = countOf('def', 12);
      const t = actionProgress(p);
      return { clip: 'def', frame: Math.round(clamp(t, 0, 1) * (n - 1)) };
    }
    case 'trick': {
      const n = countOf('xov', 12);
      const t = actionProgress(p);
      return { clip: 'xov', frame: Math.round(clamp(t, 0, 1) * (n - 1)) };
    }
    case 'stumble': {
      const n = countOf('stb', 10);
      const t = clamp(1 - p.stumbleTimer / 1.25, 0, 1);
      return { clip: 'stb', frame: Math.round(t * (n - 1)) };
    }
    case 'gbPose':
      return { clip: 'dk', frame: 9 };
    case 'celebrate':
      return { clip: 'js', frame: 11 };
    case 'pass':
    case 'inbound': {
      const t = actionProgress(p);
      return { clip: 'xov', frame: Math.round(clamp(t, 0, 1) * 5) };
    }
    case 'run':
    case 'idle':
    default: {
      const speed = Math.hypot(p.vx, p.vz);
      if (p.hasBall) {
        if (speed < 0.42) {
          const n = countOf('idle', 8);
          return { clip: 'idle', frame: Math.floor((time * 6.5 + p.index * 1.7) % n) };
        }
        const n = countOf('drib', 16);
        const f = Math.floor((((p.stridePhase / (Math.PI * 2)) % 1) + 1) % 1 * n);
        return { clip: 'drib', frame: f };
      }
      if (onDefense) {
        const n = countOf('def', 12);
        if (speed < 0.35) {
          return { clip: 'def', frame: Math.floor((time * 4.2 + p.index * 2.1) % n) };
        }
        const f = Math.floor((((p.stridePhase / (Math.PI * 2)) % 1) + 1) % 1 * n);
        return { clip: 'def', frame: f };
      }
      if (speed < 0.35) {
        const n = countOf('idle', 8);
        return { clip: 'idle', frame: Math.floor((time * 5.8 + p.index * 1.9) % n) };
      }
      if (speed < 3.6) {
        const n = countOf('walk', 12);
        const f = Math.floor((((p.stridePhase / (Math.PI * 2)) % 1) + 1) % 1 * n);
        return { clip: 'walk', frame: f };
      }
      const n = countOf('run', 16);
      const f = Math.floor((((p.stridePhase / (Math.PI * 2)) % 1) + 1) % 1 * n);
      return { clip: 'run', frame: f };
    }
  }
}

interface PlayerDrawTransform {
  anchorX: number;
  anchorY: number;
  sx: number;
  sy: number;
  tilt: number;
  midFlipAngle: number;
  drawW: number;
  drawH: number;
  ox: number;
  oy: number;
  sc: number;
  footWorldX: number;
  footWorldY: number;
  groundX: number;
  groundY: number;
  groundScale: number;
}

function computePlayerTransform(
  proj: CourtProjection,
  p: PlayerState,
  time: number,
  onDefense: boolean,
  frameW: number,
  frameH: number,
  footY: number,
  useLive3D = false,
): PlayerDrawTransform {
  const ground = proj.project(p.x, 0, p.z);
  const footWorld = proj.project(p.x, p.y, p.z);
  // In live 3D mode, LiveAthleteRig applies each player's exact distinct height (sy 0.93..1.11) and build (sxz 0.94..1.17)
  // so heads stay naturally proportional while 7'0" Stretch & 6'10" DJ Titan visibly tower over 6'2" guards!
  const heightScale = useLive3D ? 1.0 : p.profile.height / 2.0;
  const widthScale = useLive3D ? 1.0 : 0.98 + (p.profile.build - 1.0) * 0.25;
  const sc = footWorld.scale * heightScale;

  const speed = Math.hypot(p.vx, p.vz);
  const runAmt = Math.min(1, speed / 5.5);
  const isDefSlide = onDefense && !p.hasBall && p.y <= 0.04 && (p.action === 'run' || p.action === 'idle');

  let tilt = 0;
  let midFlipAngle = 0;
  if (p.action === 'dunk' && !p.dunkScored) {
    tilt = 0.055 * (useLive3D ? p.facing : 1);
    // NBA Jam insane 15-foot full front-flip / helicopter dunk!
    if (p.dunkStyle === 'frontFlip') {
      const t = actionProgress(p);
      const flipPhase = clamp((t - 0.14) / 0.56, 0, 1);
      midFlipAngle = flipPhase * Math.PI * 2 * (useLive3D ? p.facing : 1);
    }
  } else if (p.action === 'shove') {
    tilt = 0.12 * (useLive3D ? p.facing : 1);
  } else if (p.action === 'stumble') {
    tilt = (-0.11 + Math.sin(time * 24) * 0.03) * (useLive3D ? p.facing : 1);
  } else if (p.action === 'run' && !isDefSlide) {
    tilt = 0.02 * runAmt * (useLive3D ? p.facing : 1);
  }

  // Live 3D turns smoothly in 3D space (never mirrors jersey numbers backwards!); 2D fallback flips via p.facing
  let sx = (useLive3D ? 1 : p.facing) * widthScale;
  const sy = 1.0;
  if ((p.dunkStyle === 'spin360' || p.dunkStyle === 'backboardShatter') && p.action === 'dunk' && !p.dunkScored) {
    const t = actionProgress(p);
    const spinX = Math.cos(t * Math.PI * (p.dunkStyle === 'backboardShatter' ? 4 : 2));
    sx *= Math.abs(spinX) < 0.24 ? (spinX >= 0 ? 0.24 : -0.24) : spinX;
  } else if (p.action === 'trick' && p.trickType === 'spin') {
    const t = actionProgress(p);
    const spinX = Math.cos(t * Math.PI * 2);
    sx *= Math.abs(spinX) < 0.26 ? (spinX >= 0 ? 0.26 : -0.26) : spinX;
  }

  // Resolution-independent physical court size (168 * 1.18 = 198.24) so 2x HD 336x392 renders crisp!
  const atlasScale = (198.24 / Math.max(1, frameW)) * sc;
  const drawW = frameW * atlasScale;
  const drawH = frameH * atlasScale;
  const ox = -drawW * 0.5;
  const oy = -drawH * footY;

  return {
    anchorX: footWorld.x,
    anchorY: footWorld.y + 3 * sc,
    sx,
    sy,
    tilt,
    midFlipAngle,
    drawW,
    drawH,
    ox,
    oy,
    sc,
    footWorldX: footWorld.x,
    footWorldY: footWorld.y,
    groundX: ground.x,
    groundY: ground.y,
    groundScale: ground.scale,
  };
}

/**
 * Returns the exact virtual canvas screen coordinates (x, y) of the player's
 * live 3D right hand (or 2D atlas fallback) for pixel-locked basketball tracking.
 */
export function getPlayerHandScreenPos(
  proj: CourtProjection,
  p: PlayerState,
  time: number,
  assets: AssetStore,
  onDefense: boolean,
): { x: number; y: number; scale: number } | null {
  const live = assets.getLiveRig()?.renderPlayer(p, time, onDefense, false) ?? null;
  let frameW: number;
  let frameH: number;
  let footY: number;
  let hand: [number, number];
  let useLive3D = false;

  if (live) {
    frameW = live.w;
    frameH = live.h;
    footY = live.footY;
    hand = live.hand;
    useLive3D = true;
  } else {
    const { clip, frame } = pickClipAndFrame(p, time, onDefense, assets);
    const rect = assets.getClipFrame(p.profile.id, clip, frame);
    if (!rect) return null;
    frameW = rect.sw;
    frameH = rect.sh;
    footY = rect.footY;
    hand = rect.hand;
  }

  const tr = computePlayerTransform(proj, p, time, onDefense, frameW, frameH, footY, useLive3D);
  let localX = tr.ox + hand[0] * tr.drawW;
  let localY = tr.oy + hand[1] * tr.drawH;

  if (tr.midFlipAngle !== 0) {
    const cy = -tr.drawH * 0.48;
    const dx = localX;
    const dy = localY - cy;
    const cf = Math.cos(tr.midFlipAngle);
    const sf = Math.sin(tr.midFlipAngle);
    localX = dx * cf - dy * sf;
    localY = cy + dx * sf + dy * cf;
  }

  const cosT = Math.cos(tr.tilt);
  const sinT = Math.sin(tr.tilt);
  const rotX = localX * cosT - localY * sinT;
  const rotY = localX * sinT + localY * cosT;

  return {
    x: tr.anchorX + rotX * tr.sx,
    y: tr.anchorY + rotY * tr.sy,
    scale: tr.sc,
  };
}

export function shouldLockBallToHand(p: PlayerState): boolean {
  if (p.action === 'gather' || p.action === 'pumpFake' || p.action === 'gbPose') return true;
  if (p.action === 'dunk' || p.action === 'oopCatch') {
    return !p.dunkScored;
  }
  return false;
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
  bigHeadMode = false,
): void {
  if (!p.active) return;

  // Prefer true 60 FPS real-time Three.js skeletal athlete; cleanly fall back to 2D HD atlas if unavailable
  const live = assets.getLiveRig()?.renderPlayer(p, time, onDefense, true) ?? null;
  const useLive3D = live !== null;

  const { clip, frame } = pickClipAndFrame(p, time, onDefense, assets);
  const atlas = useLive3D ? null : assets.getSprite(p.profile.id);
  const rect = useLive3D ? null : assets.getClipFrame(p.profile.id, clip, frame);

  const tr = computePlayerTransform(
    proj,
    p,
    time,
    onDefense,
    live?.w ?? rect?.sw ?? 336,
    live?.h ?? rect?.sh ?? 392,
    live?.footY ?? rect?.footY ?? 0.885,
    useLive3D,
  );
  const ink = theme.inkColor;

  // 1. Grounded soft shadow + active player selection ring + ON FIRE aura
  const airFactor = Math.max(0.42, 1 - p.y * 0.13);
  ctx.save();
  const shadowGrad = ctx.createRadialGradient(
    tr.groundX,
    tr.groundY,
    4 * tr.groundScale,
    tr.groundX,
    tr.groundY,
    44 * tr.groundScale * airFactor,
  );
  shadowGrad.addColorStop(0, 'rgba(6, 7, 10, 0.58)');
  shadowGrad.addColorStop(1, 'rgba(6, 7, 10, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(
    tr.groundX,
    tr.groundY,
    46 * tr.groundScale * airFactor,
    13 * tr.groundScale * airFactor,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  if (p.isUserControlled) {
    const ringCol = p.isOnFire ? '#FF5926' : p.team === 0 ? '#F5A623' : '#38BDF8';
    const pulse = 1 + Math.sin(time * (p.isOnFire ? 15 : 8)) * 0.055;
    ctx.strokeStyle = 'rgba(8, 9, 12, 0.85)';
    ctx.lineWidth = 7.5 * tr.groundScale;
    ctx.beginPath();
    ctx.ellipse(
      tr.groundX,
      tr.groundY,
      48 * tr.groundScale * pulse,
      13.5 * tr.groundScale * pulse,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 4.0 * tr.groundScale;
    ctx.stroke();
  }

  if (p.isPassTarget) {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3.2 * tr.groundScale;
    ctx.beginPath();
    ctx.ellipse(tr.groundX, tr.groundY, 42 * tr.groundScale, 11.5 * tr.groundScale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Blazing NBA Jam ON FIRE / Heating Up / Gamebreaker aura!
  if (p.isOnFire || p.isHeatingUp || p.inGamebreakerAura || (isTeamOnFire && p.hasBall)) {
    const hot = p.isOnFire || p.inGamebreakerAura;
    const radius = (hot ? 110 : 78) * tr.sc;
    const aura = ctx.createRadialGradient(
      tr.footWorldX,
      tr.footWorldY - 88 * tr.sc,
      10 * tr.sc,
      tr.footWorldX,
      tr.footWorldY - 88 * tr.sc,
      radius,
    );
    if (p.isOnFire) {
      aura.addColorStop(0, 'rgba(255, 245, 140, 0.72)');
      aura.addColorStop(0.42, 'rgba(255, 112, 24, 0.45)');
      aura.addColorStop(1, 'rgba(220, 30, 10, 0)');
    } else if (p.isHeatingUp) {
      aura.addColorStop(0, 'rgba(255, 210, 96, 0.44)');
      aura.addColorStop(0.5, 'rgba(245, 120, 28, 0.22)');
      aura.addColorStop(1, 'rgba(245, 70, 10, 0)');
    } else {
      aura.addColorStop(0, p.team === 0 ? 'rgba(255, 224, 110, 0.56)' : 'rgba(255, 115, 115, 0.52)');
      aura.addColorStop(0.5, 'rgba(245, 120, 28, 0.28)');
      aura.addColorStop(1, 'rgba(245, 70, 10, 0)');
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(tr.footWorldX, tr.footWorldY - 88 * tr.sc, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  const applyAthleteTransform = (ax: number, ay: number, scaleYMult = 1) => {
    ctx.translate(ax, ay);
    ctx.scale(tr.sx, tr.sy * scaleYMult);
    ctx.rotate(tr.tilt);
    if (tr.midFlipAngle !== 0) {
      const cy = -tr.drawH * 0.48;
      ctx.translate(0, cy);
      ctx.rotate(tr.midFlipAngle);
      ctx.translate(0, -cy);
    }
  };

  // Dynamic NBA Jam 2010 expression: fierce ROAR face during dunks, blocks, shoves, fire & stumbles!
  const expression =
    p.isOnFire ||
    p.action === 'dunk' ||
    p.action === 'oopCatch' ||
    p.action === 'block' ||
    p.action === 'shove' ||
    p.action === 'stumble' ||
    p.action === 'gbPose' ||
    p.action === 'celebrate'
      ? 'roar'
      : 'normal';
  const jamHead = assets.getJamHead(p.profile.id, expression);

  const drawBodyAndJamHead = () => {
    let headNorm: [number, number];
    let headTilt: number;
    let headFlipX = 1;

    if (live) {
      ctx.drawImage(live.canvas, 0, 0, live.w, live.h, tr.ox, tr.oy, tr.drawW, tr.drawH);
      headNorm = live.head;
      headTilt = live.headTilt;
      headFlipX = live.headFacing;
    } else if (atlas && rect) {
      ctx.drawImage(atlas, rect.sx, rect.sy, rect.sw, rect.sh, tr.ox, tr.oy, tr.drawW, tr.drawH);
      headNorm = rect.head;
      headTilt = rect.headTilt;
    } else {
      return;
    }

    if (jamHead) {
      const hx = tr.ox + headNorm[0] * tr.drawW;
      const hy = tr.oy + headNorm[1] * tr.drawH;
      const headSize = (bigHeadMode ? 84 : 42) * tr.sc;
      ctx.save();
      ctx.translate(hx, hy);
      if (headTilt !== 0) {
        ctx.rotate(headTilt);
      }
      if (headFlipX < 0) {
        ctx.scale(-1, 1);
      }
      ctx.drawImage(
        jamHead.img,
        jamHead.sx,
        jamHead.sy,
        jamHead.sw,
        jamHead.sh,
        -headSize * 0.48,
        -headSize * (useLive3D ? 0.57 : 0.61),
        headSize,
        headSize,
      );
      ctx.restore();
    }
  };

  // 2. Render glossy Jam Arena hardwood floor reflection + live 60 FPS graphic-novel athlete + illustrated head!
  if (live || (atlas && rect)) {
    if (theme.id === 'arena') {
      const reflAlpha = Math.max(0.05, 0.22 - p.y * 0.055);
      ctx.save();
      ctx.globalAlpha = reflAlpha;
      applyAthleteTransform(tr.groundX, tr.groundY + 4 * tr.groundScale, -0.5);
      drawBodyAndJamHead();
      ctx.restore();
    }

    const dunkProg = actionProgress(p);
    const showDunkGhost = p.action === 'dunk' && !p.dunkScored && dunkProg > 0.14 && dunkProg < 0.88;
    const showTrickGhost = (p.action === 'trick' && actionProgress(p) > 0.2 && actionProgress(p) < 0.85) || p.isOnFire;
    if (showDunkGhost || showTrickGhost) {
      const ghostCount = showDunkGhost ? (p.isOnFire || p.dunkStyle === 'frontFlip' ? 3 : 2) : 1;
      for (let g = ghostCount; g >= 1; g--) {
        ctx.save();
        ctx.globalAlpha = (showDunkGhost ? 0.26 : p.isOnFire ? 0.16 : 0.17) / g;
        applyAthleteTransform(
          tr.anchorX - p.facing * g * (showDunkGhost ? 18 : 11) * tr.sc,
          tr.anchorY + (showDunkGhost ? g * 9 * tr.sc : 0),
        );
        ctx.filter =
          p.isOnFire
            ? 'sepia(1) saturate(4) hue-rotate(-22deg)'
            : p.team === 0
              ? 'sepia(0.8) saturate(2.5) hue-rotate(-8deg)'
              : 'sepia(0.7) saturate(2.5) hue-rotate(-38deg)';
        drawBodyAndJamHead();
        ctx.restore();
      }
    }

    ctx.save();
    applyAthleteTransform(tr.anchorX, tr.anchorY);
    drawBodyAndJamHead();
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(tr.anchorX, tr.anchorY - 82 * tr.sc);
    ctx.fillStyle = p.profile.jerseyPrimary;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-22 * tr.sc, -58 * tr.sc, 44 * tr.sc, 110 * tr.sc, 14 * tr.sc);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 3. Floating name badge above user-controlled player (or ON FIRE badge!)
  if (p.isUserControlled || p.isOnFire) {
    const heightMult = p.profile.height / 2.0;
    const tagY = tr.footWorldY - (bigHeadMode ? 226 : 198) * tr.sc * heightMult;
    ctx.save();
    ctx.font = '800 12px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = p.isOnFire
      ? `🔥 ${p.profile.name} ON FIRE!`
      : `${p.profile.name} #${p.profile.number}`;
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(10, 11, 15, 0.9)';
    ctx.fillRect(tr.footWorldX - tw * 0.5 + 2, tagY - 8, tw, 19);
    ctx.fillStyle = p.isOnFire ? '#FF5926' : p.team === 0 ? '#F5A623' : '#38BDF8';
    ctx.fillRect(tr.footWorldX - tw * 0.5, tagY - 10, tw, 19);
    ctx.strokeStyle = '#0D0E14';
    ctx.lineWidth = 2;
    ctx.strokeRect(tr.footWorldX - tw * 0.5, tagY - 10, tw, 19);
    ctx.fillStyle = p.isOnFire ? '#FFFDF8' : '#0D0E14';
    ctx.fillText(label, tr.footWorldX, tagY - 0.5);
    ctx.restore();
  }
}
