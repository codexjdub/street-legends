import { CourtTheme, PlayerState } from '../types';
import { CourtProjection, drawSneaker, drawTaperedLimb } from './comicStyle';

interface JointPose {
  lean: number;
  hipDrop: number;
  lKnee: [number, number];
  lFoot: [number, number];
  lFootAng: number;
  rKnee: [number, number];
  rFoot: [number, number];
  rFootAng: number;
  lEl: [number, number];
  lHand: [number, number];
  rEl: [number, number];
  rHand: [number, number];
  faceMood: 'focus' | 'hype' | 'panic' | 'cool';
}

function computePose(p: PlayerState, time: number): JointPose {
  const speed = Math.hypot(p.vx, p.vz);
  const runAmt = Math.min(1, speed / 5.5);
  const stride = Math.sin(p.stridePhase);

  const pose: JointPose = {
    lean: 0.05 + runAmt * 0.16,
    hipDrop: runAmt * Math.abs(stride) * 4,
    lKnee: [-15 + stride * 14 * runAmt, 34],
    lFoot: [-22 + stride * 24 * runAmt, 70 - Math.max(0, stride) * 8 * runAmt],
    lFootAng: 0.05 + stride * 0.18 * runAmt,
    rKnee: [15 - stride * 14 * runAmt, 34],
    rFoot: [22 - stride * 24 * runAmt, 70 - Math.max(0, -stride) * 8 * runAmt],
    rFootAng: 0.05 - stride * 0.18 * runAmt,
    lEl: [-32, -24 + Math.sin(time * 5 + p.index) * 3],
    lHand: [-26, -4 + Math.sin(time * 5 + p.index) * 3],
    rEl: [32, -24 - Math.sin(time * 5 + p.index) * 3],
    rHand: [28, 2 - Math.sin(time * 5 + p.index) * 3],
    faceMood: 'focus',
  };

  if (p.hasBall && (p.action === 'idle' || p.action === 'run')) {
    const pump = Math.sin(p.dribblePhase);
    pose.rEl = [34, -22 + pump * 8];
    pose.rHand = [38, 4 + pump * 16];
  }

  const t = p.actionDuration > 0 ? Math.min(1, 1 - p.actionTimer / p.actionDuration) : 0;

  switch (p.action) {
    case 'trick': {
      pose.faceMood = 'cool';
      pose.hipDrop = 10;
      if (p.trickType === 'crossover') {
        const whip = Math.sin(t * Math.PI);
        pose.lean = 0.34 * (t < 0.5 ? 1 : -0.6);
        pose.lKnee = [-22, 28];
        pose.rKnee = [26, 26];
        pose.rHand = [36 - whip * 52, 8];
        pose.lHand = [-30 + whip * 28, -2];
      } else if (p.trickType === 'behindBack') {
        pose.lean = 0.25;
        pose.rEl = [10, -28];
        pose.rHand = [-18, 2];
        pose.lHand = [20, 4];
      } else if (p.trickType === 'spin') {
        pose.lean = Math.sin(t * Math.PI * 2) * 0.35;
        pose.rHand = [40 * Math.cos(t * Math.PI * 2), -6];
        pose.lHand = [-40 * Math.cos(t * Math.PI * 2), -14];
      } else if (p.trickType === 'shamgod') {
        pose.lean = 0.4;
        pose.rEl = [42, -26];
        pose.rHand = [60 - t * 44, -8];
        pose.lHand = [-26, 4];
      } else if (p.trickType === 'slipSlide') {
        pose.hipDrop = 18;
        pose.lean = -0.18;
        pose.rHand = [44, 6];
        pose.lHand = [-42, -8];
      } else if (p.trickType === 'heezay') {
        pose.faceMood = 'hype';
        pose.lean = -0.22;
        pose.rEl = [24, -68];
        pose.rHand = [12, -88];
        pose.lHand = [-34, -18];
      }
      break;
    }
    case 'pumpFake': {
      pose.hipDrop = 12;
      pose.rEl = [28, -58];
      pose.rHand = [16, -78];
      pose.lEl = [-20, -56];
      pose.lHand = [-4, -76];
      break;
    }
    case 'gather': {
      pose.hipDrop = 16;
      pose.lean = 0.14;
      pose.lKnee = [-18, 26];
      pose.lFoot = [-24, 58];
      pose.rKnee = [20, 26];
      pose.rFoot = [16, 58];
      pose.lEl = [-26, -54];
      pose.lHand = [-10, -76];
      pose.rEl = [28, -56];
      pose.rHand = [16, -80];
      break;
    }
    case 'shoot': {
      pose.lean = -0.05;
      pose.lKnee = [-10, 36];
      pose.lFoot = [-14, 72];
      pose.rKnee = [14, 34];
      pose.rFoot = [10, 70];
      pose.lEl = [-20, -68];
      pose.lHand = [-6, -98];
      pose.rEl = [20, -78];
      pose.rHand = [14, -116];
      pose.faceMood = 'hype';
      break;
    }
    case 'dunk': {
      pose.faceMood = 'hype';
      pose.lean = 0.28;
      pose.lKnee = [-26, 22];
      pose.lFoot = [-44, 50];
      pose.lFootAng = 0.55;
      pose.rKnee = [24, 18];
      pose.rFoot = [6, 48];
      pose.rFootAng = 0.35;
      pose.lEl = [-38, -52];
      pose.lHand = [-52, -70];
      if (p.dunkStyle === 'windmill' || p.dunkStyle === 'spin360') {
        const ang = -Math.PI * 1.45 + t * Math.PI * 1.85;
        pose.rEl = [16 + Math.cos(ang) * 32, -52 + Math.sin(ang) * 32];
        pose.rHand = [16 + Math.cos(ang) * 58, -52 + Math.sin(ang) * 58];
      } else if (p.dunkStyle === 'tomahawk' || p.dunkStyle === 'gamebreaker') {
        const swing = -Math.PI * 0.88 + t * Math.PI * 0.85;
        pose.rEl = [18 + Math.cos(swing) * 34, -56 + Math.sin(swing) * 34];
        pose.rHand = [18 + Math.cos(swing) * 62, -56 + Math.sin(swing) * 62];
        if (p.dunkStyle === 'gamebreaker') {
          pose.lEl = [-18, -76];
          pose.lHand = [-6, -104];
        }
      } else if (p.dunkStyle === 'betweenLegs') {
        const ang = t < 0.45 ? 1.1 : -0.75;
        pose.rEl = [18 + Math.cos(ang) * 30, -28 + Math.sin(ang) * 30];
        pose.rHand = [18 + Math.cos(ang) * 52, -32 + Math.sin(ang) * 54];
      } else {
        pose.rEl = [24, -78];
        pose.rHand = [34, -108];
      }
      break;
    }
    case 'oopCatch': {
      pose.faceMood = 'hype';
      pose.lEl = [-22, -76];
      pose.lHand = [-10, -104];
      pose.rEl = [26, -78];
      pose.rHand = [24, -108];
      break;
    }
    case 'pass': {
      pose.lean = 0.22;
      pose.rEl = [38, -32];
      pose.rHand = [60, -28];
      pose.lEl = [22, -34];
      pose.lHand = [44, -30];
      break;
    }
    case 'block': {
      pose.lean = -0.06;
      pose.lKnee = [-16, 32];
      pose.lFoot = [-24, 66];
      pose.rKnee = [20, 28];
      pose.rFoot = [10, 62];
      pose.lEl = [-28, -76];
      pose.lHand = [-22, -104];
      pose.rEl = [22, -82];
      pose.rHand = [18, -118];
      pose.faceMood = 'hype';
      break;
    }
    case 'steal': {
      pose.lean = 0.36;
      pose.hipDrop = 12;
      pose.rEl = [38, -28];
      pose.rHand = [62, -14];
      pose.lEl = [-32, -26];
      pose.lHand = [-42, -14];
      break;
    }
    case 'stumble': {
      pose.faceMood = 'panic';
      pose.lean = -0.78 - Math.sin(t * Math.PI) * 0.2;
      pose.hipDrop = 24;
      pose.lKnee = [14, 24];
      pose.lFoot = [34, 46];
      pose.rKnee = [26, 12];
      pose.rFoot = [52, 24];
      pose.lEl = [-38, -38];
      pose.lHand = [-58, -54];
      pose.rEl = [26, -34];
      pose.rHand = [48, -48];
      break;
    }
    case 'celebrate':
    case 'gbPose': {
      pose.faceMood = 'hype';
      pose.lean = 0.04;
      pose.lEl = [-36, -66];
      pose.lHand = [-42, -96];
      pose.rEl = [36, -64];
      pose.rHand = [46, -92];
      break;
    }
    default:
      break;
  }

  return pose;
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  theme: CourtTheme,
  proj: CourtProjection,
  p: PlayerState,
  time: number,
  isTeamOnFire: boolean,
): void {
  const ground = proj.project(p.x, 0, p.z);
  const footWorld = proj.project(p.x, p.y, p.z);
  const heightScale = p.profile.height / 1.98;
  const buildScale = p.profile.build;
  const sc = footWorld.scale * 0.88 * heightScale;
  const ink = theme.inkColor;
  const strokeW = Math.max(2.0, 3.3 * sc);

  // 1. Ground shadow oval
  const airFactor = Math.max(0.55, 1 - p.y * 0.14);
  ctx.save();
  ctx.fillStyle = 'rgba(10, 10, 16, 0.44)';
  ctx.beginPath();
  ctx.ellipse(ground.x, ground.y, 34 * ground.scale * airFactor, 9.5 * ground.scale * airFactor, 0, 0, Math.PI * 2);
  ctx.fill();

  // Selection ring under user-controlled player
  if (p.isUserControlled) {
    const ringCol = p.team === 0 ? '#F5A623' : '#38BDF8';
    const pulse = 1 + Math.sin(time * 8) * 0.05;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 7 * ground.scale;
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, 44 * ground.scale * pulse, 12.5 * ground.scale * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 3.8 * ground.scale;
    ctx.stroke();
  }

  // Pass-target pulsing chevron
  if (p.isPassTarget) {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3.2 * ground.scale;
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, 40 * ground.scale, 11 * ground.scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Gamebreaker golden fire aura
  if (p.inGamebreakerAura || (isTeamOnFire && p.hasBall)) {
    const aura = ctx.createRadialGradient(
      footWorld.x,
      footWorld.y - 68 * sc,
      8 * sc,
      footWorld.x,
      footWorld.y - 68 * sc,
      78 * sc,
    );
    aura.addColorStop(0, 'rgba(255, 224, 110, 0.5)');
    aura.addColorStop(0.55, 'rgba(245, 130, 32, 0.25)');
    aura.addColorStop(1, 'rgba(245, 90, 20, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(footWorld.x, footWorld.y - 68 * sc, 78 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 2. Articulated Comic Ink body anchored at hip center
  const pose = computePose(p, time);
  const hipX = footWorld.x;
  const hipY = footWorld.y - (74 - pose.hipDrop) * sc;
  const skin = p.profile.skin;
  const jersey = p.profile.jerseyPrimary;
  const accent = p.profile.jerseyAccent;
  const shorts = p.profile.shortsColor;
  const shoeP = p.profile.shoePrimary;
  const shoeA = p.profile.shoeAccent;
  const sleeveColor = p.team === 0 ? '#18181D' : '#F4F1EA';
  const leftSleeve = p.profile.hasSleeve && (p.profile.sleeveArm === 'left' || p.profile.sleeveArm === 'both');
  const rightSleeve = p.profile.hasSleeve && (p.profile.sleeveArm === 'right' || p.profile.sleeveArm === 'both');
  const rimCol = theme.hasSkyscrapers ? (p.team === 0 ? '#F5A623' : '#38BDF8') : 'rgba(255,232,175,0.45)';

  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.scale(p.facing * sc * (0.94 + (buildScale - 1) * 0.65), sc);
  ctx.rotate(pose.lean);

  // Spin illusion horizontal squash on spin move / 360 dunk
  if (
    (p.action === 'trick' && p.trickType === 'spin') ||
    (p.action === 'dunk' && p.dunkStyle === 'spin360')
  ) {
    const t = p.actionDuration > 0 ? 1 - p.actionTimer / p.actionDuration : 0;
    const sx = Math.cos(t * Math.PI * 2);
    ctx.scale(Math.abs(sx) < 0.25 ? (sx >= 0 ? 0.25 : -0.25) : sx, 1);
  }

  // Back arm
  drawTaperedLimb(ctx, -18, -50, pose.lEl[0], pose.lEl[1], 14, 11.5, skin, ink, strokeW, rimCol, leftSleeve ? sleeveColor : undefined);
  drawTaperedLimb(ctx, pose.lEl[0], pose.lEl[1], pose.lHand[0], pose.lHand[1], 11.5, 9, skin, ink, strokeW, undefined, leftSleeve ? sleeveColor : undefined);

  // Back leg + sneaker
  drawTaperedLimb(ctx, -9, 4, pose.lKnee[0], pose.lKnee[1], 17, 13.5, skin, ink, strokeW, rimCol);
  drawTaperedLimb(ctx, pose.lKnee[0], pose.lKnee[1], pose.lFoot[0], pose.lFoot[1], 13.5, 10, skin, ink, strokeW);
  drawSneaker(ctx, pose.lFoot[0] + 4, pose.lFoot[1] + 2, pose.lFootAng, shoeP, shoeA, '#F4F1EA', ink, strokeW);

  // Front leg + sneaker
  drawTaperedLimb(ctx, 9, 4, pose.rKnee[0], pose.rKnee[1], 17.5, 14, skin, ink, strokeW, rimCol);
  drawTaperedLimb(ctx, pose.rKnee[0], pose.rKnee[1], pose.rFoot[0], pose.rFoot[1], 14, 10.5, skin, ink, strokeW);
  drawSneaker(ctx, pose.rFoot[0] + 4, pose.rFoot[1] + 2, pose.rFootAng, shoeP, shoeA, '#F4F1EA', ink, strokeW);

  // Baggy mesh shorts
  ctx.beginPath();
  ctx.moveTo(-21, -4);
  ctx.lineTo(21, -4);
  ctx.lineTo(28, 27);
  ctx.lineTo(3, 28);
  ctx.lineTo(0, 14);
  ctx.lineTo(-4, 28);
  ctx.lineTo(-28, 26);
  ctx.closePath();
  ctx.fillStyle = shorts;
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(14, -2, 5.5, 28);
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Tank jersey torso
  const tw = 21 * (0.94 + (buildScale - 1) * 0.55);
  ctx.beginPath();
  ctx.moveTo(-tw, -56);
  ctx.lineTo(-10, -59);
  ctx.quadraticCurveTo(0, -48, 10, -59);
  ctx.lineTo(tw, -56);
  ctx.lineTo(tw - 2, -2);
  ctx.lineTo(-tw + 2, -2);
  ctx.closePath();
  ctx.fillStyle = jersey;
  ctx.fill();

  // Trim & cel highlight strip
  ctx.fillStyle = accent;
  ctx.fillRect(tw - 9, -52, 5.5, 48);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(-tw + 4, -50, 7, 42);

  // Crisp jersey number (always reads upright left-to-right!)
  ctx.save();
  ctx.scale(p.facing < 0 ? -1 : 1, 1);
  ctx.fillStyle = p.profile.jerseyText;
  ctx.font = '900 26px "Bebas Neue", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.profile.number, 0, -28);
  ctx.restore();

  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;
  ctx.stroke();

  // Neck
  ctx.fillStyle = skin;
  ctx.fillRect(-6, -66, 12, 12);

  // Head + hairstyle + fluttering headband ribbons + expressive face
  ctx.save();
  ctx.translate(2, -71);

  if (p.profile.hasHeadband) {
    const wave = Math.sin(time * 16 + p.index * 2.1) * 4.5;
    ctx.strokeStyle = p.profile.headbandColor;
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.quadraticCurveTo(-24, -12 + wave, -36, -3 + wave);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-10, -7);
    ctx.quadraticCurveTo(-22, 0 - wave, -32, 9 + wave);
    ctx.stroke();
  }

  if (p.profile.hairStyle === 'afro') {
    ctx.fillStyle = p.profile.hairColor;
    ctx.beginPath();
    ctx.arc(-2, -14, 19.5, 0, Math.PI * 2);
    ctx.arc(-14, -6, 10.5, 0, Math.PI * 2);
    ctx.arc(8, -22, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.arc(-2, -14, 19.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sculpted head contour
  ctx.beginPath();
  ctx.moveTo(-10.5, -14);
  ctx.arc(0, -11, 11.8, Math.PI, 0, false);
  ctx.lineTo(11.2, -1);
  ctx.quadraticCurveTo(9, 7, 1, 7.5);
  ctx.quadraticCurveTo(-9, 6, -11.2, -3);
  ctx.closePath();
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;
  ctx.stroke();

  if (p.profile.hairStyle === 'fade' || p.profile.hairStyle === 'buzz') {
    ctx.fillStyle = p.profile.hairColor;
    ctx.beginPath();
    ctx.arc(0, -13, 11.5, Math.PI, 0, false);
    ctx.lineTo(10, -10.5);
    ctx.lineTo(-10, -10.5);
    ctx.closePath();
    ctx.fill();
  } else if (p.profile.hairStyle === 'cornrows') {
    ctx.fillStyle = p.profile.hairColor;
    for (let i = -8; i <= 8; i += 4) {
      ctx.fillRect(i - 1.5, -23.5, 3, 11);
    }
  }

  if (p.profile.hasHeadband) {
    ctx.fillStyle = p.profile.headbandColor;
    ctx.fillRect(-11.8, -17, 23.6, 5.4);
    ctx.strokeStyle = ink;
    ctx.lineWidth = strokeW * 0.55;
    ctx.strokeRect(-11.8, -17, 23.6, 5.4);
  }

  // Expressive Comic Face
  if (pose.faceMood === 'panic') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(5, -7, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(6.2, -7, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2, -12.5);
    ctx.lineTo(9, -14.5);
    ctx.stroke();
    ctx.fillStyle = '#180B0C';
    ctx.beginPath();
    ctx.ellipse(5, 1.5, 3.6, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = ink;
    ctx.fillRect(3, -8.5, 4.6, 2.8);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(1.5, -10.8);
    ctx.lineTo(9, -8.6);
    ctx.stroke();
    if (pose.faceMood === 'hype') {
      ctx.fillStyle = '#180B0C';
      ctx.beginPath();
      ctx.ellipse(5, 1.2, 4.2, 2.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F7F5F0';
      ctx.fillRect(2.2, -0.6, 5.4, 1.7);
    } else if (pose.faceMood === 'cool') {
      ctx.strokeStyle = '#F7F5F0';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(2.5, 1);
      ctx.lineTo(8, -0.5);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Front arm (with optional wristbands / sleeve)
  drawTaperedLimb(ctx, 18, -50, pose.rEl[0], pose.rEl[1], 14.5, 11.5, skin, ink, strokeW, rimCol, rightSleeve ? sleeveColor : undefined);
  drawTaperedLimb(ctx, pose.rEl[0], pose.rEl[1], pose.rHand[0], pose.rHand[1], 11.5, 9, skin, ink, strokeW, undefined, rightSleeve ? sleeveColor : undefined);
  if (p.profile.hasWristbands) {
    ctx.fillStyle = accent;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.fillRect(pose.rHand[0] - 5, pose.rHand[1] - 6, 8, 5);
    ctx.strokeRect(pose.rHand[0] - 5, pose.rHand[1] - 6, 8, 5);
  }

  ctx.restore();

  // Subtle floating name tag above user-controlled player
  if (p.isUserControlled) {
    const tagY = footWorld.y - 180 * sc;
    ctx.save();
    ctx.font = '800 13px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = `${p.profile.name} #${p.profile.number}`;
    const tw2 = ctx.measureText(label).width + 14;
    ctx.fillStyle = '#0D0E14';
    ctx.fillRect(footWorld.x - tw2 * 0.5 + 2, tagY - 8, tw2, 19);
    ctx.fillStyle = p.team === 0 ? '#F5A623' : '#38BDF8';
    ctx.fillRect(footWorld.x - tw2 * 0.5, tagY - 10, tw2, 19);
    ctx.strokeStyle = '#0D0E14';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(footWorld.x - tw2 * 0.5, tagY - 10, tw2, 19);
    ctx.fillStyle = '#0D0E14';
    ctx.fillText(label, footWorld.x, tagY - 0.5);
    ctx.restore();
  }
}
