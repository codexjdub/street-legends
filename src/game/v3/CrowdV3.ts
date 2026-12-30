import * as THREE from 'three';
import type { CourtId } from '../types';
import {
  type AvatarV3Instance,
  type PackedAvatar,
  instantiatePackedAvatar,
} from './AvatarV3';
import {
  OFF,
  type SolvedFrames,
  createFrameArray,
  createPose,
  solveRigPose,
} from './RigV3';

interface FanAgent {
  avatar: AvatarV3Instance;
  pose: Float32Array;
  frames: SolvedFrames;
  baseX: number;
  baseZ: number;
  zOffset: number;
  phase: number;
  hypeOffset: number;
  stance: number; // 0 = hands-on-hips, 1 = casual clap, 2 = arms-folded/relaxed
}

/**
 * 12 real 3D Microsoft-Rocketbox animated spectators lining the sideline/fence,
 * grouped organically in clusters and reacting dynamically to dunks & crowdHype!
 */
export class CrowdV3 {
  private fans: FanAgent[] = [];
  private group = new THREE.Group();
  private courtZBase = -7.65;

  constructor(packedFans: PackedAvatar[], scene: THREE.Scene) {
    scene.add(this.group);
    if (packedFans.length === 0) return;

    // Organic streetball fan clusters instead of a robotic evenly-spaced grid
    const spots: Array<[number, number, number]> = [
      [-9.8, 0.15, 0.98],
      [-8.7, 0.38, 1.03],
      [-6.5, 0.08, 0.95],
      [-5.2, 0.42, 1.04],
      [-3.8, 0.18, 0.97],
      [-1.4, 0.25, 1.02],
      [0.4, 0.46, 0.96],
      [2.1, 0.12, 1.04],
      [3.9, 0.35, 0.99],
      [5.6, 0.14, 1.02],
      [7.4, 0.36, 0.96],
      [9.4, 0.2, 1.03],
    ];
    for (let i = 0; i < spots.length; i++) {
      const [fx, zOff, tall] = spots[i];
      const packed = packedFans[i % packedFans.length];
      const av = instantiatePackedAvatar(`fan_${i}`, packed, this.group as unknown as THREE.Scene, false);
      av.bodyGroup.scale.setScalar(av.size * tall);
      const baseZ = this.courtZBase - zOff;
      av.container.position.set(fx, 0, baseZ);
      av.container.rotation.y = Math.atan2(-fx * 0.18, 6.5);
      const pose = createPose();
      const frames = createFrameArray();
      solveRigPose(pose, av.rig, frames);
      av.applyFrames(frames);

      this.fans.push({
        avatar: av,
        pose,
        frames,
        baseX: fx,
        baseZ,
        zOffset: zOff,
        phase: i * 1.37,
        hypeOffset: (i % 4) * 0.16,
        stance: i % 3,
      });
    }
  }

  /** Positions fans cleanly behind the LED ribbon board in Jam Arena, or right behind the fence/rail outdoors */
  setCourt(courtId: CourtId): void {
    this.courtZBase = courtId === 'arena' ? -8.52 : -7.62;
    for (const f of this.fans) {
      f.baseZ = this.courtZBase - f.zOffset;
    }
  }

  update(time: number, crowdHype: number, ballX: number): void {
    const hype = Math.max(0, Math.min(1, crowdHype));
    for (let i = 0; i < this.fans.length; i++) {
      const f = this.fans[i];
      const t = time * (2.4 + hype * 3.4) + f.phase;
      const bounce = Math.sin(t) * (0.014 + hype * 0.045);
      const jump = hype > 0.45 ? Math.max(0, Math.sin(t * 1.45)) * (hype - 0.4) * 0.38 : 0;

      f.avatar.container.position.set(f.baseX, jump, f.baseZ);
      const lookYaw = Math.atan2((ballX - f.baseX) * 0.32, 7.2);
      f.avatar.container.rotation.y = lookYaw;

      const p = f.pose;
      p[OFF.pel + 1] = 0.99 + bounce;
      p[OFF.neck] = Math.sin(t * 0.5) * 0.03;
      p[OFF.neck + 1] = 0.56;
      p[OFF.neck + 2] = 0.03 + hype * 0.04;

      const cheer = Math.max(0, Math.min(1, hype * 1.35 - f.hypeOffset * 0.3));
      const clap = Math.sin(t * 2.1) * 0.085;
      if (cheer > 0.35) {
        const wave = Math.sin(t * 1.9 + i) * 0.14;
        p[OFF.aLt] = 0.28 + wave;
        p[OFF.aLt + 1] = 0.52 + cheer * 0.28;
        p[OFF.aLt + 2] = 0.22;
        p[OFF.aRt] = -0.28 + wave;
        p[OFF.aRt + 1] = 0.52 + cheer * 0.28;
        p[OFF.aRt + 2] = 0.22;
      } else if (f.stance === 0) {
        // Casual hands-on-hips streetball spectator stance
        p[OFF.aLt] = 0.26;
        p[OFF.aLt + 1] = -0.02;
        p[OFF.aLt + 2] = 0.08;
        p[OFF.aRt] = -0.26;
        p[OFF.aRt + 1] = -0.02;
        p[OFF.aRt + 2] = 0.08;
      } else if (f.stance === 1) {
        // Rhythmic courtside clapping
        p[OFF.aLt] = 0.18 - Math.abs(clap);
        p[OFF.aLt + 1] = 0.06 + Math.sin(t) * 0.03;
        p[OFF.aLt + 2] = 0.28;
        p[OFF.aRt] = -0.18 + Math.abs(clap);
        p[OFF.aRt + 1] = 0.06 + Math.sin(t) * 0.03;
        p[OFF.aRt + 2] = 0.28;
      } else {
        // Relaxed leaning-in with one hand up cheering softly
        p[OFF.aLt] = 0.22;
        p[OFF.aLt + 1] = -0.12;
        p[OFF.aLt + 2] = 0.14;
        p[OFF.aRt] = -0.24;
        p[OFF.aRt + 1] = 0.22 + Math.sin(t) * 0.05;
        p[OFF.aRt + 2] = 0.24;
      }

      solveRigPose(p, f.avatar.rig, f.frames);
      f.avatar.applyFrames(f.frames);
    }
  }
}
