import * as THREE from 'three';
import {
  type AvatarV3Instance,
  type PackedAvatar,
  instantiatePackedAvatar,
  loadPackedAvatar,
  loadPackedCrowd,
} from '../v3/AvatarV3';
import { type MotionMatcher, loadMotionMatcher } from '../v3/MotionMatcher';
import { OFF, type SolvedFrames, createFrameArray, createPose, solveRigPose } from '../v3/RigV3';
import { AnimatorV4 } from './AnimatorV4';
import {
  BALL_R,
  type BallV4,
  type PhaseV4,
  type PlayerV4,
  RIM_Y,
  RIM_Z,
  THREE_ARC_R,
  type VenueId,
} from './typesV4';
import { WorldV4 } from './WorldV4';

interface FanV4 {
  av: AvatarV3Instance;
  pose: Float32Array;
  frames: SolvedFrames;
  x: number;
  z: number;
  phase: number;
  stance: number;
}

interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

const LEGEND_IDS = ['silk', 'stretch', 'brickhouse', 'bonafide', 'treysmooth', 'djtitan'] as const;

export interface StageFrameInputV4 {
  venue: VenueId;
  phase: PhaseV4;
  players: PlayerV4[];
  ball: BallV4;
  possession: 0 | 1;
  needClear: boolean;
  gbActiveTeam: -1 | 0 | 1;
  bigHead: boolean;
  crowdHype: number;
  shakeMag: number;
  simTime: number;
  dt: number;
  isTightDefense: (p: PlayerV4) => boolean;
}

function makeSoftBlobTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(0,0,0,0.62)');
  gr.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

function makePassRingTex(colorHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.strokeStyle = colorHex;
  g.lineWidth = 10;
  g.setLineDash([24, 14]);
  g.beginPath();
  g.arc(64, 64, 50, 0, Math.PI * 2);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Full-3D Behind-the-Back Streetball Stage Renderer:
 * - Crisp ACES Filmic PBR rendering with tight golden-hour directional shadows
 * - Per-foot & per-body real-time ground contact AO blobs (zero floating feet!)
 * - 10 real animated 3D Microsoft-Rocketbox spectators along the back cage wall
 * - 3D dotted pass-arc preview + spinning target ring + pulsing clear-the-arc line
 * - Dramatic behind-the-back 3D cage camera + low-angle slow-mo dunk cam!
 */
export class StageV4 {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private world: WorldV4 | null = null;
  private avatars = new Map<string, AvatarV3Instance>();
  private animators = new Map<string, AnimatorV4>();
  private mm: MotionMatcher | null = null;
  private fans: FanV4[] = [];
  private ready = false;
  private curVenue: VenueId = 'rucker';

  // Ground contact AO blobs under every sneaker & body (grounds players physically on concrete!)
  private underMesh: THREE.InstancedMesh | null = null;
  private underM = new THREE.Matrix4();

  // 3D Dotted Pass-Arc Preview + Spinning Target Ring + Clear-Past-Arc Glow Ring!
  private passDots: THREE.InstancedMesh | null = null;
  private passRing: THREE.Mesh | null = null;
  private clearArc: THREE.Mesh | null = null;
  private dotM = new THREE.Matrix4();

  // Sparks & Dust particles
  private sparks: Spark[] = [];
  private sparkInst: THREE.InstancedMesh | null = null;
  private sparkDummy = new THREE.Object3D();
  private sparkCol = new THREE.Color();

  // Dynamic behind-the-back & dunk-cam state
  private camPos = new THREE.Vector3(0, 3.8, 12.6);
  private camLook = new THREE.Vector3(0, 1.5, 2.2);
  private dunkSide = 1;
  private ballDrawn = new THREE.Vector3(0, 1.1, 7.6);
  private _proj = new THREE.Vector3();
  private _ballTmp = new THREE.Vector3();
  private _rotQ = new THREE.Quaternion();
  private viewW = 1280;
  private viewH = 720;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 160);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    try {
      const r = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: 'high-performance',
      });
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.04;
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer = r;
    } catch {
      this.renderer = null;
      return;
    }

    this.world = new WorldV4(this.scene);

    // Per-foot & center contact AO blobs
    const blobGeo = new THREE.PlaneGeometry(0.68, 0.68);
    blobGeo.rotateX(-Math.PI * 0.5);
    const blobMat = new THREE.MeshBasicMaterial({
      map: makeSoftBlobTex(),
      transparent: true,
      depthWrite: false,
    });
    this.underMesh = new THREE.InstancedMesh(blobGeo, blobMat, 24);
    this.underMesh.frustumCulled = false;
    this.scene.add(this.underMesh);

    // 3D Dotted Pass-Arc Preview + Rotating Teammate Target Ring!
    const dotGeo = new THREE.SphereGeometry(0.045, 8, 6);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 });
    this.passDots = new THREE.InstancedMesh(dotGeo, dotMat, 22);
    this.passDots.visible = false;
    this.passDots.frustumCulled = false;
    this.scene.add(this.passDots);

    const pRingGeo = new THREE.PlaneGeometry(1.18, 1.18);
    pRingGeo.rotateX(-Math.PI * 0.5);
    this.passRing = new THREE.Mesh(
      pRingGeo,
      new THREE.MeshBasicMaterial({
        map: makePassRingTex('#facc15'),
        transparent: true,
        depthWrite: false,
      }),
    );
    this.passRing.position.y = 0.022;
    this.passRing.visible = false;
    this.scene.add(this.passRing);

    // Pulsing 3-Point Clear-Arc indicator when defense grabs a board or steal!
    const arcGeo = new THREE.RingGeometry(THREE_ARC_R - 0.14, THREE_ARC_R + 0.14, 56, 1, 0, Math.PI);
    arcGeo.rotateX(-Math.PI * 0.5);
    this.clearArc = new THREE.Mesh(
      arcGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.clearArc.position.set(0, 0.025, RIM_Z);
    this.clearArc.visible = false;
    this.scene.add(this.clearArc);

    // Sparks / Dust / Fire ember InstancedMesh
    this.sparkInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
      140,
    );
    this.sparkInst.count = 0;
    this.sparkInst.frustumCulled = false;
    this.scene.add(this.sparkInst);

    this.resize(window.innerWidth, window.innerHeight);
    void this.loadAssets();
  }

  isReady(): boolean {
    return this.ready && this.renderer !== null;
  }

  resize(w: number, h: number): void {
    this.viewW = Math.max(320, w);
    this.viewH = Math.max(240, h);
    if (!this.renderer) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.viewW, this.viewH, false);
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;
    this.camera.aspect = this.viewW / this.viewH;
    this.camera.updateProjectionMatrix();
  }

  private async loadAssets(): Promise<void> {
    try {
      const [mm, crowdPacked, ...legendPacked] = await Promise.all([
        loadMotionMatcher(),
        loadPackedCrowd(),
        ...LEGEND_IDS.map((id) => loadPackedAvatar(id)),
      ]);
      this.mm = mm;

      for (let i = 0; i < LEGEND_IDS.length; i++) {
        const id = LEGEND_IDS[i];
        const av = instantiatePackedAvatar(id, legendPacked[i], this.scene, true);
        av.container.visible = false;
        this.avatars.set(id, av);
        this.animators.set(id, new AnimatorV4(av, i < 3 ? Math.PI : 0));
      }

      this.buildCrowd(crowdPacked);
      this.ready = this.avatars.size > 0 && this.mm !== null;
    } catch {
      this.ready = false;
    }
  }

  private buildCrowd(packed: PackedAvatar[]): void {
    if (!packed.length) return;
    // 10 real 3D Rocketbox fans standing organically along the back baseline behind the cage!
    const spots: Array<[number, number, number]> = [
      [-6.1, -3.15, 0.97],
      [-5.1, -3.32, 1.03],
      [-3.6, -3.12, 0.96],
      [-2.1, -3.28, 1.02],
      [-0.8, -3.35, 0.99],
      [0.9, -3.25, 1.04],
      [2.1, -3.14, 0.98],
      [4.4, -3.22, 1.02],
      [5.5, -3.12, 0.95],
      [6.4, -3.3, 1.01],
    ];
    for (let i = 0; i < spots.length; i++) {
      const [fx, fz, sc] = spots[i];
      const av = instantiatePackedAvatar(`fan_${i}`, packed[i % packed.length], this.scene, false);
      av.bodyGroup.scale.setScalar(av.size * sc);
      av.container.position.set(fx, 0, fz);
      const pose = createPose();
      const frames = createFrameArray();
      solveRigPose(pose, av.rig, frames);
      av.applyFrames(frames);
      this.fans.push({ av, pose, frames, x: fx, z: fz, phase: i * 1.43, stance: i % 3 });
    }
  }

  emitSparks(x: number, y: number, z: number, count: number, r: number, g: number, b: number, speed = 3.2): void {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= 140) this.sparks.shift();
      this.sparks.push({
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * speed * 1.4,
        vy: Math.random() * speed * 1.15 + 0.4,
        vz: (Math.random() - 0.5) * speed * 1.4,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.35,
        size: 0.035 + Math.random() * 0.04,
        r,
        g,
        b,
      });
    }
  }

  triggerSlamEffects(fire = true): void {
    this.world?.triggerRimFlex(fire ? 1.5 : 1.0);
    this.world?.net.impulseSwish(0, 0.55, fire ? 4.4 : 3.2);
    this.emitSparks(0, RIM_Y, RIM_Z, fire ? 34 : 20, 1.0, fire ? 0.52 : 0.8, 0.14, fire ? 4.2 : 3.0);
  }

  triggerSwishEffects(vx: number, vz: number): void {
    this.world?.net.impulseSwish(vx * 0.25, vz * 0.25, 2.8);
    this.emitSparks(0, RIM_Y - 0.15, RIM_Z, 12, 1.0, 0.88, 0.45, 1.8);
  }

  project(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    this._proj.set(x, y, z).project(this.camera);
    return {
      x: (this._proj.x * 0.5 + 0.5) * this.viewW,
      y: (-this._proj.y * 0.5 + 0.5) * this.viewH,
      visible: this._proj.z < 1.0,
    };
  }

  snapAnimators(): void {
    for (const a of this.animators.values()) a.snap();
  }

  renderFrame(inp: StageFrameInputV4): Map<string, THREE.Vector3> {
    const headMap = new Map<string, THREE.Vector3>();
    if (!this.ready || !this.renderer || !this.world || !this.mm) return headMap;

    if (inp.venue !== this.curVenue) {
      this.curVenue = inp.venue;
      this.world.setVenue(inp.venue, this.scene);
    }

    const dt = Math.min(0.05, Math.max(0.001, inp.dt));
    this._ballTmp.set(inp.ball.x, Math.max(BALL_R, inp.ball.y), inp.ball.z);

    let handBall: THREE.Vector3 | null = null;
    let dunker: PlayerV4 | null = null;
    let rimHanging = false;
    let underIdx = 0;

    const putBlob = (x: number, y: number, z: number, scale: number) => {
      if (!this.underMesh || underIdx >= 24) return;
      const k = scale * Math.max(0, Math.min(1, 1 - y * 1.15));
      if (k > 0.03) {
        this.underMesh.setMatrixAt(underIdx++, this.underM.makeScale(k, 1, k).setPosition(x, 0.009, z));
      }
    };

    // 1. Step all active full-3D Rocketbox Legends!
    for (const p of inp.players) {
      const av = this.avatars.get(p.def.id);
      const anim = this.animators.get(p.def.id);
      if (!av || !anim) continue;

      if (!p.active) {
        av.container.visible = false;
        av.ringMesh.visible = false;
        av.fireRingMesh.visible = false;
        continue;
      }

      av.container.visible = true;
      av.rig.K = inp.bigHead ? 1.54 : 1.06;

      if (p.action === 'dunk' || p.action === 'hang') {
        dunker = p;
        if (p.action === 'hang') rimHanging = true;
        if (p.action === 'dunk' && Math.abs(p.dunkStartX) > 0.2) {
          this.dunkSide = p.dunkStartX >= 0 ? 1 : -1;
        }
      }

      const out = anim.step(p, dt, inp.simTime, inp.isTightDefense(p), this.mm, this._ballTmp);
      headMap.set(p.def.id, out.headWorld);

      // Ground contact AO blobs directly under both sneakers & body center!
      putBlob(out.footLWorld.x, out.footLWorld.y - 0.08, out.footLWorld.z, 0.54);
      putBlob(out.footRWorld.x, out.footRWorld.y - 0.08, out.footRWorld.z, 0.54);
      putBlob(
        (out.footLWorld.x + out.footRWorld.x) * 0.5,
        Math.min(out.footLWorld.y, out.footRWorld.y) - 0.08,
        (out.footLWorld.z + out.footRWorld.z) * 0.5,
        1.18,
      );

      // Crisp team-coded underfoot rings (Blue = You, Gold = Active User, Red = Rival when user has GB/fire)
      const showRing = inp.phase !== 'TITLE' && (p.team === 0 || p.isOnFire);
      av.syncRings(
        p.x,
        p.z,
        p.isUser && inp.phase !== 'TITLE',
        showRing && !p.isUser && p.team === 0,
        p.isOnFire,
        inp.gbActiveTeam === p.team,
        inp.simTime,
      );
      if (p.team === 0 && !p.isUser && inp.phase !== 'TITLE') {
        av.ringMat.color.setHex(0x2563eb);
      } else if (p.isUser && inp.phase !== 'TITLE') {
        av.ringMat.color.setHex(0x38bdf8);
      }

      if (
        p.hasBall &&
        out.handBallWorld &&
        (inp.ball.mode === 'HELD' || (inp.ball.mode === 'DUNK' && !p.dunkScored))
      ) {
        handBall = out.handBallWorld;
      }
    }

    if (this.underMesh) {
      this.underMesh.count = underIdx;
      this.underMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Position & spin 3D pebbled basketball cleanly
    const prevBall = this._ballTmp.copy(this.ballDrawn);
    if (handBall) {
      this.ballDrawn.lerp(handBall, 1 - Math.exp(-dt * 28));
    } else {
      this.ballDrawn.set(inp.ball.x, Math.max(BALL_R, inp.ball.y), inp.ball.z);
    }
    this.world.ballMesh.position.copy(this.ballDrawn);
    const mvX = this.ballDrawn.x - prevBall.x;
    const mvZ = this.ballDrawn.z - prevBall.z;
    const mvD = Math.hypot(mvX, mvZ);
    if (mvD > 0.001 && mvD < 1.2) {
      this._rotQ.setFromAxisAngle(new THREE.Vector3(mvZ / mvD, 0, -mvX / mvD), (mvD / BALL_R) * 0.72);
      this.world.ballMesh.quaternion.premultiply(this._rotQ);
    }
    if (inp.ball.isFire) {
      this.emitSparks(this.ballDrawn.x, this.ballDrawn.y, this.ballDrawn.z, 2, 1.0, 0.52, 0.1, 1.1);
    }

    // 3. 3D Dotted Pass-Arc Preview + Rotating Teammate Target Ring!
    const user = inp.players.find((p) => p.active && p.isUser);
    const passTgt = inp.players.find((p) => p.active && p.isPassTarget);
    if (
      this.passDots &&
      this.passRing &&
      inp.phase === 'PLAYING' &&
      user?.hasBall &&
      passTgt &&
      user.action !== 'dunk' &&
      user.action !== 'shoot'
    ) {
      this.passDots.visible = true;
      this.passRing.visible = true;
      this.passRing.position.set(passTgt.x, 0.022, passTgt.z);
      this.passRing.rotation.y += dt * 1.4;
      const dist = Math.hypot(passTgt.x - this.ballDrawn.x, passTgt.z - this.ballDrawn.z);
      const count = Math.min(22, Math.max(4, Math.round(dist / 0.36)));
      const lift = 0.55 + dist * 0.07;
      for (let i = 0; i < 22; i++) {
        const u = (i + 0.8) / (count + 0.6);
        const s = i < count ? 1 : 0;
        this.dotM
          .makeScale(s, s, s)
          .setPosition(
            this.ballDrawn.x + (passTgt.x - this.ballDrawn.x) * u,
            this.ballDrawn.y + (1.25 - this.ballDrawn.y) * u + lift * 4 * u * (1 - u) * 0.48,
            this.ballDrawn.z + (passTgt.z - this.ballDrawn.z) * u,
          );
        this.passDots.setMatrixAt(i, this.dotM);
      }
      this.passDots.instanceMatrix.needsUpdate = true;
    } else if (this.passDots && this.passRing) {
      this.passDots.visible = false;
      this.passRing.visible = false;
    }

    // 4. Pulsing 3-Point Clear-Arc indicator
    if (this.clearArc) {
      this.clearArc.visible = inp.needClear && inp.phase === 'PLAYING' && inp.possession === 0;
      if (this.clearArc.visible) {
        (this.clearArc.material as THREE.MeshBasicMaterial).opacity = 0.48 + 0.34 * Math.sin(inp.simTime * 8);
      }
    }

    // 5. Update 10 real 3D Rocketbox fans cheering behind the back fence!
    const hype = Math.max(0, Math.min(1, inp.crowdHype));
    for (let i = 0; i < this.fans.length; i++) {
      const f = this.fans[i];
      const t = inp.simTime * (2.5 + hype * 3.5) + f.phase;
      const jump = hype > 0.45 ? Math.max(0, Math.sin(t * 1.45)) * (hype - 0.4) * 0.36 : 0;
      f.av.container.position.set(f.x, jump, f.z);
      f.av.container.rotation.y = Math.atan2(this.ballDrawn.x - f.x, Math.max(2.0, this.ballDrawn.z - f.z));
      const p = f.pose;
      p[OFF.pel + 1] = 0.99 + Math.sin(t) * (0.014 + hype * 0.04);
      if (hype > 0.42) {
        const w = Math.sin(t * 2 + i) * 0.14;
        p[OFF.aLt] = 0.28 + w;
        p[OFF.aLt + 1] = 0.56 + hype * 0.24;
        p[OFF.aLt + 2] = 0.2;
        p[OFF.aRt] = -0.28 + w;
        p[OFF.aRt + 1] = 0.56 + hype * 0.24;
        p[OFF.aRt + 2] = 0.2;
      } else if (f.stance === 0) {
        p[OFF.aLt] = 0.25;
        p[OFF.aLt + 1] = -0.04;
        p[OFF.aLt + 2] = 0.08;
        p[OFF.aRt] = -0.25;
        p[OFF.aRt + 1] = -0.04;
        p[OFF.aRt + 2] = 0.08;
      } else if (f.stance === 1) {
        const cl = Math.abs(Math.sin(t * 2.1) * 0.08);
        p[OFF.aLt] = 0.18 - cl;
        p[OFF.aLt + 1] = 0.06;
        p[OFF.aLt + 2] = 0.26;
        p[OFF.aRt] = -0.18 + cl;
        p[OFF.aRt + 1] = 0.06;
        p[OFF.aRt + 2] = 0.26;
      } else {
        p[OFF.aLt] = 0.22;
        p[OFF.aLt + 1] = -0.14;
        p[OFF.aLt + 2] = 0.12;
        p[OFF.aRt] = -0.24;
        p[OFF.aRt + 1] = 0.2 + Math.sin(t) * 0.05;
        p[OFF.aRt + 2] = 0.22;
      }
      solveRigPose(p, f.av.rig, f.frames);
      f.av.applyFrames(f.frames);
    }

    // 6. Update Sparks / Embers
    if (this.sparkInst) {
      let sc = 0;
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          this.sparks.splice(i, 1);
          continue;
        }
        s.vy -= 9.5 * dt;
        s.x += s.vx * dt;
        s.y = Math.max(0.03, s.y + s.vy * dt);
        s.z += s.vz * dt;
        const k = (1 - s.life / s.maxLife) * s.size;
        this.sparkDummy.position.set(s.x, s.y, s.z);
        this.sparkDummy.scale.setScalar(k);
        this.sparkDummy.updateMatrix();
        this.sparkInst.setMatrixAt(sc, this.sparkDummy.matrix);
        this.sparkInst.setColorAt(sc, this.sparkCol.setRGB(s.r, s.g, s.b));
        sc++;
      }
      this.sparkInst.count = sc;
      this.sparkInst.instanceMatrix.needsUpdate = true;
      if (this.sparkInst.instanceColor) this.sparkInst.instanceColor.needsUpdate = true;
    }

    // 7. TRUE BEHIND-THE-BACK 3D STREETBALL CAMERA + CINEMATIC LOW-ANGLE DUNK CAM!
    const focusX = this.ballDrawn.x;
    const focusZ = this.ballDrawn.z;
    let wantPos: THREE.Vector3;
    let wantLook: THREE.Vector3;

    if (inp.phase === 'TITLE') {
      // Sweeping low-angle showcase inside sunlit Rucker Park cage!
      const sw = Math.sin(inp.simTime * 0.28);
      wantPos = new THREE.Vector3(sw * 2.8, 3.05, 10.9 + Math.cos(inp.simTime * 0.22) * 0.9);
      wantLook = new THREE.Vector3(sw * 0.8, 1.55, 1.8);
    } else if (dunker) {
      // Dramatic low-angle NBA Street poster dunk-cam looking UP at the rim!
      wantPos = new THREE.Vector3(this.dunkSide * 3.85, 2.05, 4.35);
      wantLook = new THREE.Vector3(dunker.x * 0.45, Math.max(2.15, dunker.y + 1.15), 0.35);
    } else {
      // Behind-the-back 3D perspective: hoop straight ahead, players huge and deep in the cage!
      const camZ = Math.max(10.6, Math.min(14.2, focusZ + 5.9));
      const camX = Math.max(-3.6, Math.min(3.6, focusX * 0.62));
      const camY = 3.15 + Math.max(0, (camZ - 10.5) * 0.22);
      wantPos = new THREE.Vector3(camX, camY, camZ);
      wantLook = new THREE.Vector3(
        focusX * 0.36,
        1.52 + (inp.ball.mode === 'SHOT' ? Math.min(0.9, Math.max(0, this.ballDrawn.y - 2.3) * 0.35) : 0),
        Math.max(0.2, Math.min(3.6, focusZ * 0.32)),
      );
    }

    const alpha = 1 - Math.exp(-dt * (dunker ? 7.5 : 4.8));
    this.camPos.lerp(wantPos, alpha);
    this.camLook.lerp(wantLook, alpha);

    // Hide any background/non-user player that gets right inside the lens
    for (const p of inp.players) {
      const av = this.avatars.get(p.def.id);
      if (!av || !p.active) continue;
      if (inp.phase === 'PLAYING' && !p.isUser && !dunker) {
        const dCam = Math.hypot(p.x - this.camPos.x, p.z - this.camPos.z);
        if (dCam < 1.05 && this.camPos.y < p.y + 2.3) av.container.visible = false;
      }
    }

    const shk = inp.shakeMag * 0.014;
    const sx = shk > 0.001 ? (Math.random() - 0.5) * shk : 0;
    const sy = shk > 0.001 ? (Math.random() - 0.5) * shk : 0;
    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook.x + sx * 0.5, this.camLook.y + sy * 0.5, this.camLook.z);
    this.camera.updateMatrixWorld(true);

    this.world.update(dt, inp.simTime, focusX, focusZ, this.ballDrawn, rimHanging);
    this.renderer.render(this.scene, this.camera);
    return headMap;
  }

  dispose(): void {
    this.renderer?.dispose();
    this.renderer = null;
    this.ready = false;
  }
}
