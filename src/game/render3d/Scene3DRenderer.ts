import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  BallState,
  CourtId,
  GamePhase,
  HOOP_X,
  HoopVisualState,
  PlayerState,
  RIM_Y,
} from '../types';
import { Arena3D, Ball3DInstance, create3DBasketball } from './Arena3D';
import { AnimatorV3 } from '../v3/AnimatorV3';
import {
  type AvatarV3Instance,
  instantiatePackedAvatar,
  loadPackedAvatar,
  loadPackedCrowd,
} from '../v3/AvatarV3';
import { CrowdV3 } from '../v3/CrowdV3';
import { type MotionMatcher, loadMotionMatcher } from '../v3/MotionMatcher';
import { StreetPropsV3 } from '../v3/StreetPropsV3';

export interface Scene3DFrameInput {
  courtId: CourtId;
  phase: GamePhase;
  players: PlayerState[];
  ball: BallState;
  leftHoop: HoopVisualState;
  rightHoop: HoopVisualState;
  possession: 0 | 1;
  gbActiveTeam: -1 | 0 | 1;
  bigHeadMode: boolean;
  crowdHype: number;
  shakeMag: number;
  simTime: number;
  dt: number;
  isTightDefense: (p: PlayerState) => boolean;
}

const LEGEND_IDS = ['stretch', 'silk', 'brickhouse', 'bonafide', 'treysmooth', 'djtitan'] as const;

export class Scene3DRenderer {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private arena: Arena3D | null = null;
  private props: StreetPropsV3 | null = null;
  private crowd: CrowdV3 | null = null;
  private ball3D: Ball3DInstance | null = null;
  private avatars = new Map<string, AvatarV3Instance>();
  private animators = new Map<string, AnimatorV3>();
  private motionMatcher: MotionMatcher | null = null;
  private ready = false;
  private currentCourt: CourtId = 'arena';

  // Dynamic NBA Street / Broadcast 3D camera + dunk-cam zoom
  private camPos = new THREE.Vector3(0, 4.35, 13.4);
  private camTarget = new THREE.Vector3(0, 1.45, -0.5);
  private _projTmp = new THREE.Vector3();
  private _ballVec = new THREE.Vector3();
  private lastViewportW = 1280;
  private lastViewportH = 720;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 130);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    try {
      const r = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.0;
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer = r;

      // PMREM HDR environment map for real specular reflections on hardwood, glass backboards, metal fences & rain puddles!
      const pmrem = new THREE.PMREMGenerator(r);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      // Selective HDR-only Unreal Bloom (only emissive > 1.14 blooms: ON FIRE, shockwaves, neon curbs, rim flash)
      const composer = new EffectComposer(r);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.22, 0.28, 1.14);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    } catch {
      this.renderer = null;
      return;
    }

    this.arena = new Arena3D(this.scene);
    this.props = new StreetPropsV3(this.scene);
    this.ball3D = create3DBasketball(this.scene);
    this.resize(window.innerWidth, window.innerHeight);
    void this.loadAssets();
  }

  isReady(): boolean {
    return this.ready && this.renderer !== null;
  }

  resize(width: number, height: number): void {
    const w = Math.max(320, width);
    const h = Math.max(240, height);
    this.lastViewportW = w;
    this.lastViewportH = h;
    if (!this.renderer) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }
  }

  private async loadAssets(): Promise<void> {
    try {
      const [mm, crowdPacked, ...legendPacked] = await Promise.all([
        loadMotionMatcher(),
        loadPackedCrowd(),
        ...LEGEND_IDS.map((id) => loadPackedAvatar(id)),
      ]);
      this.motionMatcher = mm;

      for (let i = 0; i < LEGEND_IDS.length; i++) {
        const id = LEGEND_IDS[i];
        const av = instantiatePackedAvatar(id, legendPacked[i], this.scene, true);
        av.container.visible = false;
        this.avatars.set(id, av);
        this.animators.set(id, new AnimatorV3(av, i < 3 ? Math.PI * 0.45 : -Math.PI * 0.45));
      }

      this.crowd = new CrowdV3(crowdPacked, this.scene);
      this.crowd.setCourt(this.currentCourt);
      this.ready = this.avatars.size > 0 && this.motionMatcher !== null;
    } catch {
      this.ready = false;
    }
  }

  triggerSlamBurst(hoopX: number, fire = true): void {
    if (!this.ball3D || !this.arena) return;
    this.ball3D.emitBurst(new THREE.Vector3(hoopX, RIM_Y, 0), fire ? 36 : 22, fire ? 0xff9422 : 0xffe484);
    this.arena.triggerCameraFlashes(fire ? 1.6 : 1.15);
    this.props?.triggerShockwave(hoopX, 0, fire ? 0xff7b18 : 0xf5b52e);
  }

  triggerGlassShatterBurst(hoopX: number): void {
    if (!this.ball3D || !this.arena) return;
    this.ball3D.emitBurst(new THREE.Vector3(hoopX, RIM_Y + 0.35, 0), 46, 0xccf4ff);
    this.arena.triggerCameraFlashes(1.9);
    this.props?.triggerShockwave(hoopX, 0, 0x38bdf8);
  }

  /** Projects a 3D world point (x, y, z) to CSS viewport pixel coordinates for HUD tags & shot meter */
  projectWorldToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    this._projTmp.set(x, y, z).project(this.camera);
    const sx = (this._projTmp.x * 0.5 + 0.5) * this.lastViewportW;
    const sy = (-this._projTmp.y * 0.5 + 0.5) * this.lastViewportH;
    return { x: sx, y: sy, visible: this._projTmp.z < 1.0 };
  }

  renderFrame(input: Scene3DFrameInput): void {
    if (!this.ready || !this.renderer || !this.arena || !this.ball3D || !this.motionMatcher) return;

    if (input.courtId !== this.currentCourt) {
      this.currentCourt = input.courtId;
      this.arena.setCourt(input.courtId);
      this.props?.setCourt(input.courtId);
      this.crowd?.setCourt(input.courtId);
    }

    const dt = Math.min(0.05, Math.max(0.001, input.dt));
    this._ballVec.set(input.ball.x, Math.max(0.145, input.ball.y), input.ball.z);

    // 1. Step all 6 full-3D Microsoft-Rocketbox Legends with 72-clip Trajectory Motion Matching!
    let handSyncedBallPos: THREE.Vector3 | null = null;
    let activeDunker: PlayerState | null = null;

    for (const p of input.players) {
      const av = this.avatars.get(p.profile.id);
      const anim = this.animators.get(p.profile.id);
      if (!av || !anim) continue;

      if (!p.active) {
        av.container.visible = false;
        av.ringMesh.visible = false;
        av.fireRingMesh.visible = false;
        continue;
      }

      av.container.visible = true;
      // Optional Big Head arcade mode cleanly scales the real 3D head bone!
      av.rig.K = input.bigHeadMode ? 1.55 : 1.06;

      if (p.action === 'dunk' || p.action === 'oopCatch') {
        activeDunker = p;
      }

      const targetHoopX = p.team === 0 ? HOOP_X : -HOOP_X;
      const out = anim.step(
        p,
        dt,
        input.simTime,
        input.isTightDefense(p),
        this.motionMatcher,
        this._ballVec,
        targetHoopX,
      );

      av.syncRings(
        p.x,
        p.z,
        p.isUserControlled && input.phase !== 'TITLE',
        p.isPassTarget && input.phase !== 'TITLE',
        p.isOnFire,
        input.gbActiveTeam === p.team,
        input.simTime,
      );

      if (
        p.hasBall &&
        out.handBallWorldPos &&
        (input.ball.mode === 'HELD' || (input.ball.mode === 'DUNK' && !p.dunkScored))
      ) {
        handSyncedBallPos = out.handBallWorldPos;
      }
    }

    // 2. Position 3D pebbled leather basketball (locked to 3D hand during dribbles/dunks, true 3D arc on shots!)
    if (handSyncedBallPos) {
      this.ball3D.mesh.position.copy(handSyncedBallPos);
    } else {
      this.ball3D.mesh.position.set(input.ball.x, Math.max(0.145, input.ball.y), input.ball.z);
    }
    this.ball3D.mesh.rotation.z = -input.ball.spin;
    this.ball3D.mesh.rotation.x += dt * (input.ball.mode === 'SHOT' ? 9 : 4);
    this.ball3D.updateParticles(dt, input.ball.isFire);

    // 3. Update 3D Arena, Physics Breakaway Hoops, Streetball Props & 12 Real 3D Animated Spectators!
    this.arena.update(dt, input.simTime, input.leftHoop, input.rightHoop, input.crowdHype);
    this.props?.update(dt, input.simTime);
    this.crowd?.update(input.simTime, input.crowdHype, input.ball.x);

    // 4. Dynamic Console Broadcast & Cinematic Dunk-Cam!
    let wantCamX = 0;
    let wantCamY = 4.35;
    let wantCamZ = 13.6;
    let wantLookX = 0;
    let wantLookY = 1.4;
    let wantLookZ = -0.6;

    if (input.phase === 'TITLE') {
      const pan = Math.sin(input.simTime * 0.32) * 3.6;
      wantCamX = pan;
      wantCamY = 3.55;
      wantCamZ = 12.2;
      wantLookX = pan * 0.72;
      wantLookY = 1.35;
      wantLookZ = -0.4;
    } else if (activeDunker || input.phase === 'GAMEBREAKER_L2') {
      const hoopSide = activeDunker
        ? activeDunker.dunkTargetHoopX >= 0
          ? 1
          : -1
        : input.ball.x >= 0
          ? 1
          : -1;
      const rimX = hoopSide * HOOP_X;
      // Dramatic low-angle NBA Street poster dunk-cam!
      wantCamX = rimX - hoopSide * 2.85;
      wantCamY = 2.65;
      wantCamZ = 5.65;
      wantLookX = rimX - hoopSide * 0.55;
      wantLookY = 2.35;
      wantLookZ = 0.0;
    } else {
      const lead = input.possession === 0 ? 1.65 : -1.65;
      const focusX = Math.max(-7.8, Math.min(7.8, input.ball.x * 0.76 + lead));
      const ballLift =
        input.ball.mode === 'SHOT' || input.ball.mode === 'ALLEY_OOP'
          ? Math.min(1.1, Math.max(0, input.ball.y - 2.2) * 0.35)
          : 0;
      wantCamX = focusX;
      wantCamY = 4.15 + ballLift * 0.4;
      wantCamZ = 12.6;
      wantLookX = focusX * 0.96;
      wantLookY = 1.35 + ballLift * 0.55;
      wantLookZ = Math.max(-2.0, Math.min(1.2, input.ball.z * 0.25 - 0.55));
    }

    const camAlpha = 1 - Math.exp(-dt * (activeDunker ? 8.0 : 5.4));
    this.camPos.lerp(new THREE.Vector3(wantCamX, wantCamY, wantCamZ), camAlpha);
    this.camTarget.lerp(new THREE.Vector3(wantLookX, wantLookY, wantLookZ), camAlpha);

    const shake = input.shakeMag * 0.016;
    const sx = shake > 0.001 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0.001 ? (Math.random() - 0.5) * shake : 0;
    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camTarget.x + sx * 0.5, this.camTarget.y + sy * 0.5, this.camTarget.z);
    this.camera.updateMatrixWorld(true);

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    this.composer?.dispose();
    this.renderer?.dispose();
    this.composer = null;
    this.renderer = null;
    this.ready = false;
  }
}
