import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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
import { ATHLETE_3D_ARCHETYPES, Athlete3DInstance, create3DAthlete } from './Athlete3D';
import { type CmuMocapBank, loadCmuMocapBank } from './CmuMocapBank';
import { stepAthlete3D } from './Motion3D';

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

export class Scene3DRenderer {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private driverScene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private arena: Arena3D | null = null;
  private ball3D: Ball3DInstance | null = null;
  private athletes = new Map<string, Athlete3DInstance>();
  private cmuBank: CmuMocapBank | null = null;
  private ready = false;
  private currentCourt: CourtId = 'arena';

  // Smooth dynamic NBA Jam broadcast camera state
  private camPos = new THREE.Vector3(0, 4.6, 13.8);
  private camTarget = new THREE.Vector3(0, 1.4, -0.5);
  private _projTmp = new THREE.Vector3();
  private lastViewportW = 1280;
  private lastViewportH = 720;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 120);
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
      r.toneMappingExposure = 1.12;
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer = r;
    } catch {
      this.renderer = null;
      return;
    }

    this.arena = new Arena3D(this.scene);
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
  }

  private async loadAssets(): Promise<void> {
    try {
      const loader = new GLTFLoader();
      const headImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = './assets/sprites/jam_heads.webp';
      });

      const [athleteGltf, mixamoGltf, cmuBank] = await Promise.all([
        loader.loadAsync('./assets/models/athlete.glb'),
        loader.loadAsync('./assets/models/Xbot.glb'),
        loadCmuMocapBank('./assets/mocap/cmu_basketball.json'),
      ]);
      this.cmuBank = cmuBank;

      athleteGltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(athleteGltf.scene);
      const size = new THREE.Vector3();
      box.getSize(size);
      const minY = box.min.y;
      const height = Math.max(1.0, size.y);

      const ids = Object.keys(ATHLETE_3D_ARCHETYPES);
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const ath = create3DAthlete(
          ATHLETE_3D_ARCHETYPES[id],
          athleteGltf,
          mixamoGltf,
          headImg,
          minY,
          height,
          this.scene,
          this.driverScene,
          i,
        );
        ath.container.visible = false;
        this.athletes.set(id, ath);
      }

      this.ready = this.athletes.size > 0;
    } catch {
      this.ready = false;
    }
  }

  triggerSlamBurst(hoopX: number, fire = true): void {
    if (!this.ball3D || !this.arena) return;
    this.ball3D.emitBurst(new THREE.Vector3(hoopX, RIM_Y, 0), fire ? 32 : 20, fire ? 0xff9422 : 0xffe484);
    this.arena.triggerCameraFlashes(fire ? 1.5 : 1.1);
  }

  triggerGlassShatterBurst(hoopX: number): void {
    if (!this.ball3D || !this.arena) return;
    this.ball3D.emitBurst(new THREE.Vector3(hoopX, RIM_Y + 0.35, 0), 40, 0xccf4ff);
    this.arena.triggerCameraFlashes(1.8);
  }

  /** Projects a 3D world point (x, y, z) to CSS viewport pixel coordinates for HUD tags & shot meter! */
  projectWorldToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    this._projTmp.set(x, y, z).project(this.camera);
    const sx = (this._projTmp.x * 0.5 + 0.5) * this.lastViewportW;
    const sy = (-this._projTmp.y * 0.5 + 0.5) * this.lastViewportH;
    return { x: sx, y: sy, visible: this._projTmp.z < 1.0 };
  }

  renderFrame(input: Scene3DFrameInput): void {
    if (!this.ready || !this.renderer || !this.arena || !this.ball3D) return;

    if (input.courtId !== this.currentCourt) {
      this.currentCourt = input.courtId;
      this.arena.setCourt(input.courtId);
    }

    const dt = Math.min(0.05, Math.max(0.001, input.dt));

    // 1. Update all 6 sculpted 3D athletes with real CMU optical mocap + Mixamo off-ball locomotion
    let handSyncedBallPos: THREE.Vector3 | null = null;
    let activeDunker: PlayerState | null = null;

    for (const p of input.players) {
      const ath = this.athletes.get(p.profile.id);
      if (!ath) continue;
      if (!p.active) {
        ath.container.visible = false;
        ath.ringMesh.visible = false;
        ath.fireRingMesh.visible = false;
        continue;
      }

      ath.container.visible = true;
      if (p.action === 'dunk' || p.action === 'oopCatch') {
        activeDunker = p;
      }

      const out = stepAthlete3D(ath, p, dt, input.simTime, input.isTightDefense(p), this.cmuBank);
      ath.setExpression(out.roar, input.bigHeadMode, out.facingRight);
      ath.syncHeadAndRings(
        p.x,
        p.z,
        p.isUserControlled && input.phase !== 'TITLE',
        p.isPassTarget && input.phase !== 'TITLE',
        p.isOnFire,
        input.gbActiveTeam === p.team,
        input.simTime,
        this.camera,
      );

      if (
        p.hasBall &&
        out.handBallWorldPos &&
        (input.ball.mode === 'HELD' || (input.ball.mode === 'DUNK' && !p.dunkScored))
      ) {
        handSyncedBallPos = out.handBallWorldPos;
      }
    }

    // 2. Position 3D pebbled leather basketball (locked to 3D hand during dribbles/dunks, true 3D flight on shots/passes!)
    if (handSyncedBallPos) {
      this.ball3D.mesh.position.copy(handSyncedBallPos);
    } else {
      this.ball3D.mesh.position.set(input.ball.x, Math.max(0.145, input.ball.y), input.ball.z);
    }
    this.ball3D.mesh.rotation.z = -input.ball.spin;
    this.ball3D.mesh.rotation.x += dt * (input.ball.mode === 'SHOT' ? 9 : 4);
    this.ball3D.updateParticles(dt, input.ball.isFire);

    // 3. Update 3D Arena, Hoops, Breakaway Rims, Physics Nets & Camera Flashes
    this.arena.update(dt, input.simTime, input.leftHoop, input.rightHoop, input.crowdHype);

    // 4. Dynamic NBA Jam Broadcast 3D Camera (smoothly tracks fast breaks + zooms right into the rim on dunks & Gamebreakers!)
    let wantCamX = 0;
    let wantCamY = 4.55;
    let wantCamZ = 14.2;
    let wantLookX = 0;
    let wantLookY = 1.45;
    let wantLookZ = -0.6;

    if (input.phase === 'TITLE') {
      const pan = Math.sin(input.simTime * 0.32) * 3.8;
      wantCamX = pan;
      wantCamY = 3.9;
      wantCamZ = 13.6;
      wantLookX = pan * 0.7;
      wantLookY = 1.4;
      wantLookZ = -0.3;
    } else if (activeDunker || input.phase === 'GAMEBREAKER_L2') {
      const hoopSide = activeDunker
        ? activeDunker.dunkTargetHoopX >= 0
          ? 1
          : -1
        : input.ball.x >= 0
          ? 1
          : -1;
      const rimX = hoopSide * HOOP_X;
      // Dramatic rim-zoom broadcast angle just like NBA Jam: On Fire Edition!
      wantCamX = rimX - hoopSide * 2.55;
      wantCamY = 2.95;
      wantCamZ = 6.2;
      wantLookX = rimX - hoopSide * 0.65;
      wantLookY = 2.35;
      wantLookZ = 0.0;
    } else {
      const lead = input.possession === 0 ? 1.8 : -1.8;
      const focusX = Math.max(-7.8, Math.min(7.8, input.ball.x * 0.74 + lead));
      const ballLift =
        input.ball.mode === 'SHOT' || input.ball.mode === 'ALLEY_OOP'
          ? Math.min(1.1, Math.max(0, input.ball.y - 2.2) * 0.35)
          : 0;
      wantCamX = focusX;
      wantCamY = 4.35 + ballLift * 0.4;
      wantCamZ = 13.4;
      wantLookX = focusX * 0.96;
      wantLookY = 1.38 + ballLift * 0.55;
      wantLookZ = Math.max(-2.0, Math.min(1.2, input.ball.z * 0.25 - 0.55));
    }

    const camAlpha = 1 - Math.exp(-dt * (activeDunker ? 7.5 : 5.2));
    this.camPos.lerp(new THREE.Vector3(wantCamX, wantCamY, wantCamZ), camAlpha);
    this.camTarget.lerp(new THREE.Vector3(wantLookX, wantLookY, wantLookZ), camAlpha);

    const shake = input.shakeMag * 0.016;
    const sx = shake > 0.001 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0.001 ? (Math.random() - 0.5) * shake : 0;
    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camTarget.x + sx * 0.5, this.camTarget.y + sy * 0.5, this.camTarget.z);
    this.camera.updateMatrixWorld(true);

    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.renderer?.dispose();
    this.renderer = null;
    this.ready = false;
  }
}
