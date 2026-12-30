import { SoundEngine } from '../audio';
import { COURTS, ROSTER } from '../roster';
import {
  addGamebreakerFill,
  applyScoreChange,
  checkWinner,
  computeScoreDelta,
  computeShotMakeChance,
  computeTrickAward,
  isThreePointer,
} from '../rules';
import { AssetStore } from '../render/AssetStore';
import {
  CourtProjection,
  HalftonePatterns,
  VH,
  VW,
  createHalftonePatterns,
  drawComicBall,
} from '../render/comicStyle';
import { drawCourtBackground, drawHoopBack, drawHoopFront } from '../render/CourtRenderer';
import { EffectsRenderer } from '../render/EffectsRenderer';
import { drawPlayer, getPlayerHandScreenPos, shouldLockBallToHand } from '../render/PlayerRenderer';
import { Scene3DRenderer } from '../render3d/Scene3DRenderer';
import {
  BallState,
  CalloutEvent,
  ControlPreset,
  CourtId,
  Difficulty,
  DunkStyle,
  GameMode,
  GamePhase,
  GameSnapshot,
  GRAVITY,
  HALF_LENGTH,
  HALF_WIDTH,
  HOOP_X,
  HoopVisualState,
  MatchStats,
  PlayerState,
  RIM_Y,
  ShotMeterHUD,
  SquadSize,
  TrickType,
} from '../types';
import { computeAIDecision } from './AIController';
import {
  createBallState,
  launchPass,
  launchShot,
  setBallLoose,
  updateBall,
} from './BallPhysics';
import { CONTROL_LEGENDS, CONTROL_PRESET_ORDER, InputManager } from './InputManager';

const TRICK_NAMES: Record<TrickType, { label: string; pts: number }> = {
  crossover: { label: 'CROSSOVER', pts: 2000 },
  behindBack: { label: 'BEHIND THE BACK', pts: 2600 },
  spin: { label: 'SPIN CYCLE', pts: 3000 },
  shamgod: { label: 'SHAMGOD', pts: 3800 },
  slipSlide: { label: 'SLIP-N-SLIDE', pts: 4200 },
  heezay: { label: 'OFF THE HEEZAY!', pts: 6500 },
};

const TRICK_LIST: TrickType[] = [
  'crossover',
  'behindBack',
  'spin',
  'shamgod',
  'slipSlide',
  'heezay',
];

const DUNK_STYLES: DunkStyle[] = [
  'tomahawk',
  'spin360',
  'windmill',
  'frontFlip',
  'betweenLegs',
  'backboardShatter',
  'selfOop',
];

function createEmptyStats(): MatchStats {
  return {
    dunks: [0, 0],
    ankleBreakers: [0, 0],
    blocks: [0, 0],
    steals: [0, 0],
    twos: [0, 0],
    gamebreakers: [0, 0],
    maxTrickChain: 0,
    totalTrickPoints: 0,
  };
}

function createHoopState(): HoopVisualState {
  return { rimFlex: 0, rimVel: 0, netWave: 0, netDir: 1, backboardShake: 0, fireTimer: 0 };
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private ht: HalftonePatterns;
  private assets = new AssetStore(false);
  private scene3D: Scene3DRenderer | null = null;
  private proj = new CourtProjection();
  private effects = new EffectsRenderer();
  private input: InputManager;
  private sound = new SoundEngine();

  private phase: GamePhase = 'TITLE';
  private courtId: CourtId = 'rucker';
  private difficulty: Difficulty = 'street';
  private gameMode: GameMode = 'street21';
  private squadSize: SquadSize = 3;
  private bigHeadMode = false;
  private showControls = true;

  private players: PlayerState[] = [];
  private ball: BallState = createBallState();
  private leftHoop = createHoopState();
  private rightHoop = createHoopState();

  private scores: [number, number] = [0, 0];
  private possession: 0 | 1 = 0;
  private gbMeter: [number, number] = [0, 0];
  private gbActiveTeam: -1 | 0 | 1 = -1;
  private gbActiveLevel: 0 | 1 | 2 = 0;
  private gbTimer = 0;

  private pendingTrickPoints = 0;
  private trickMultiplier = 1;
  private trickComboLabel = '';
  private trickBankTimer = 0;
  private lastTrickType: TrickType | null = null;

  private stats: MatchStats = createEmptyStats();
  private winner: -1 | 0 | 1 = -1;
  private userControlIndex = 1; // SILK starts with the ball
  private inboundTeam: 0 | 1 = 0;
  private stateTimer = 0;

  private l2Timer = 0;
  private l2Team: 0 | 1 = 0;
  private l2BannerText = '';
  private l2Scored = false;

  private callout: CalloutEvent | null = null;
  private calloutSeq = 1;
  private shotMeter: ShotMeterHUD = {
    visible: false,
    screenX: 50,
    screenY: 50,
    value: 0,
    sweetCenter: 0.72,
    sweetWidth: 0.16,
    feedback: '',
    feedbackTimer: 0,
  };

  private hitStopTimer = 0;
  private timeScale = 1.0;
  private shakeMag = 0;
  private crowdHype = 0;
  private simTime = 0;
  private lastRenderDt = 0.016;
  private rafId = 0;
  private lastNow = 0;
  private lastHudPush = 0;
  private onSnapshot: (snap: GameSnapshot) => void;

  // Responsive canvas cover viewport mapping
  private viewScale = 1;
  private viewOffX = 0;
  private viewOffY = 0;

  private onResize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;

    this.scene3D?.resize(w, h);

    // Cover-fit virtual 1280x720 keeping vertical court action well framed
    this.viewScale = Math.min(w / VW, h / VH);
    const coverScale = Math.max(w / VW, h / VH);
    // Blend toward cover on wide screens so there are no black bars!
    this.viewScale = coverScale;
    this.viewOffX = (w - VW * this.viewScale) * 0.5;
    this.viewOffY = (h - VH * this.viewScale) * 0.5;
  };

  private onFirstGesture = () => {
    this.sound.unlock();
  };

  constructor(canvas: HTMLCanvasElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.ht = createHalftonePatterns(ctx);
    this.input = new InputManager(canvas);
    this.onSnapshot = onSnapshot;

    const canvas3d = document.getElementById('game-canvas-3d') as HTMLCanvasElement | null;
    if (canvas3d) {
      this.scene3D = new Scene3DRenderer(canvas3d);
    }

    this.initPlayers();
    this.setupInbound(0, true);
    this.phase = 'TITLE';

    window.addEventListener('resize', this.onResize);
    window.addEventListener('pointerdown', this.onFirstGesture, { once: false });
    window.addEventListener('keydown', this.onFirstGesture, { once: false });
    this.onResize();

    this.lastNow = performance.now();
    this.pushSnapshot(true);
    this.loop(this.lastNow);
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointerdown', this.onFirstGesture);
    window.removeEventListener('keydown', this.onFirstGesture);
    this.scene3D?.dispose();
    this.input.dispose();
    this.sound.dispose();
  }

  setCourt(courtId: CourtId): void {
    this.courtId = courtId;
    this.pushSnapshot(true);
  }

  setDifficulty(diff: Difficulty): void {
    this.difficulty = diff;
    this.pushSnapshot(true);
  }

  setGameMode(mode: GameMode): void {
    this.gameMode = mode;
    this.pushSnapshot(true);
  }

  setSquadSize(size: SquadSize): void {
    this.squadSize = size;
    this.applySquadActiveFlags();
    this.setupInbound(0, true);
    this.pushSnapshot(true);
  }

  toggleBigHeadMode(): void {
    this.bigHeadMode = !this.bigHeadMode;
    this.pushSnapshot(true);
  }

  setControlPreset(preset: ControlPreset): void {
    this.input.setPreset(preset);
    this.pushSnapshot(true);
  }

  cycleControlPreset(): void {
    const idx = CONTROL_PRESET_ORDER.indexOf(this.input.getPreset());
    const next = CONTROL_PRESET_ORDER[(idx + 1) % CONTROL_PRESET_ORDER.length];
    this.input.setPreset(next);
    this.pushSnapshot(true);
  }

  toggleMute(): void {
    this.sound.unlock();
    this.sound.toggleMute();
    this.pushSnapshot(true);
  }

  toggleControls(): void {
    this.showControls = !this.showControls;
    this.pushSnapshot(true);
  }

  togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
    }
    this.pushSnapshot(true);
  }

  returnToTitle(): void {
    this.phase = 'TITLE';
    this.scores = [0, 0];
    this.gbMeter = [0, 0];
    this.gbActiveTeam = -1;
    this.gbActiveLevel = 0;
    this.gbTimer = 0;
    this.stats = createEmptyStats();
    this.winner = -1;
    this.resetAllStreaks();
    this.setupInbound(0, true);
    this.pushSnapshot(true);
  }

  startMatch(): void {
    this.sound.unlock();
    this.scores = [0, 0];
    this.gbMeter = [0, 0];
    this.gbActiveTeam = -1;
    this.gbActiveLevel = 0;
    this.gbTimer = 0;
    this.pendingTrickPoints = 0;
    this.trickMultiplier = 1;
    this.trickComboLabel = '';
    this.lastTrickType = null;
    this.stats = createEmptyStats();
    this.winner = -1;
    this.callout = null;
    this.leftHoop.fireTimer = 0;
    this.rightHoop.fireTimer = 0;
    this.resetAllStreaks();
    this.applySquadActiveFlags();
    this.phase = 'PLAYING';
    this.setupInbound(0, true);
    this.triggerCallout(
      this.squadSize === 1 ? '1-ON-1 BLACKTOP!' : this.squadSize === 2 ? 'JAM TIP OFF!' : 'TIP OFF!',
      `${this.squadSize}V${this.squadSize} · FIRST TO ${this.getTargetScore()}`,
      'gold',
      1.4,
    );
    this.sound.speakAnnouncer('Welcome to Street Legends! Tip off!', true);
    this.pushSnapshot(true);
  }

  private resetAllStreaks(): void {
    for (const p of this.players) {
      p.streakCount = 0;
      p.isHeatingUp = false;
      p.isOnFire = false;
    }
  }

  private applySquadActiveFlags(): void {
    // 1v1 Blacktop: Silk(1) vs Bonafide(3)
    // 2v2 JAM: Stretch(0) & Silk(1) vs Bonafide(3) & Trey Smooth(5)
    // 3v3 Street: Full 6-player roster
    if (this.squadSize === 1) {
      for (const p of this.players) {
        p.active = p.index === 1 || p.index === 3;
      }
      this.players[1].defendTargetIndex = 3;
      this.players[3].defendTargetIndex = 1;
    } else if (this.squadSize === 2) {
      for (const p of this.players) {
        p.active = p.index !== 2 && p.index !== 4;
      }
      this.players[0].defendTargetIndex = 5;
      this.players[1].defendTargetIndex = 3;
      this.players[3].defendTargetIndex = 1;
      this.players[5].defendTargetIndex = 0;
    } else {
      for (const p of this.players) {
        p.active = true;
        p.defendTargetIndex = p.team === 0 ? p.index + 3 : p.index - 3;
      }
    }
  }

  private getTargetScore(): number {
    return this.gameMode === 'pickup11' ? 11 : 21;
  }

  private initPlayers(): void {
    this.players = ROSTER.map((profile, index) => ({
      profile,
      index,
      team: profile.team,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: profile.team === 0 ? 1 : -1,
      turbo: 100,
      isSprinting: false,
      hasBall: false,
      action: 'idle',
      actionTimer: 0,
      actionDuration: 0,
      trickType: 'crossover',
      trickCooldown: 0,
      dunkStyle: 'tomahawk',
      dunkStartX: 0,
      dunkStartZ: 0,
      dunkTargetHoopX: HOOP_X,
      dunkPeakY: 2.2,
      dunkScored: false,
      stumbleTimer: 0,
      stealCooldown: 0,
      shotCharge: 0,
      shotSweetSpot: 0.72,
      shotReleased: false,
      dribblePhase: index * 0.9,
      stridePhase: index * 1.1,
      defendTargetIndex: profile.team === 0 ? index + 3 : index - 3,
      cutTimer: 0,
      cutCooldown: 1.5,
      pumpFakeWindow: 0,
      isUserControlled: false,
      isPassTarget: false,
      inGamebreakerAura: false,
      highlightTimer: 0,
      streakCount: 0,
      isHeatingUp: false,
      isOnFire: false,
      active: true,
    }));
    this.applySquadActiveFlags();
  }

  private setupInbound(team: 0 | 1, resetCenter = false): void {
    this.possession = team;
    this.inboundTeam = team;
    const dir = team === 0 ? 1 : -1;

    const basePositions: Array<[number, number]> = resetCenter
      ? [
          [-2.8, -3.3], // 0 Stretch
          [-3.8, 0.0], // 1 Silk (handler)
          [-2.6, 3.4], // 2 Brickhouse
          [2.8, 0.0], // 3 Bonafide
          [6.8, -1.6], // 4 DJ Titan
          [4.2, 3.3], // 5 Trey Smooth
        ]
      : [
          [-dir * 5.2, -3.2],
          [-dir * 6.5, 0.0],
          [-dir * 4.8, 3.3],
          [dir * 2.2, 0.0],
          [dir * 5.8, -1.8],
          [dir * 3.8, 3.2],
        ];

    for (let i = 0; i < 6; i++) {
      const p = this.players[i];
      const posIdx = team === 0 ? i : (i + 3) % 6;
      const [bx, bz] = basePositions[posIdx];
      p.x = bx;
      p.z = bz;
      p.y = 0;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.facing = p.team === 0 ? 1 : -1;
      p.hasBall = false;
      p.action = 'idle';
      p.actionTimer = 0;
      p.actionDuration = 0;
      p.stumbleTimer = 0;
      p.shotCharge = 0;
      p.turbo = p.isOnFire ? 100 : Math.min(100, p.turbo + 35);
      p.inGamebreakerAura = this.gbActiveTeam === p.team;
    }

    const handlerIdx = team === 0 ? 1 : 3;
    const handler = this.players[handlerIdx];
    handler.hasBall = true;
    this.ball = createBallState();
    this.ball.carrierIndex = handlerIdx;
    this.ball.lastTouchTeam = team;
    this.ball.lastTouchIndex = handlerIdx;
    this.ball.isFire = handler.isOnFire || this.gbActiveTeam === team;
    this.ball.x = handler.x + handler.facing * 0.5;
    this.ball.y = 1.0;
    this.ball.z = handler.z;

    if (team === 0) {
      this.userControlIndex = handlerIdx;
    } else {
      this.userControlIndex = 1;
    }
    this.updateUserFlags();
  }

  private updateUserFlags(): void {
    const team0 = this.players.filter((p) => p.active && p.team === 0);
    if (!team0.some((p) => p.index === this.userControlIndex)) {
      this.userControlIndex = 1;
    }
    let passTarget = -1;
    if (this.possession === 0 && this.players[this.userControlIndex]?.hasBall) {
      const mates = this.players.filter((p) => p.active && p.team === 0 && p.index !== this.userControlIndex);
      mates.sort((a, b) => b.x - a.x);
      passTarget = mates[0]?.index ?? -1;
    }
    for (const p of this.players) {
      p.isUserControlled = p.active && p.index === this.userControlIndex && this.phase !== 'TITLE';
      p.isPassTarget = p.active && p.index === passTarget && this.phase !== 'TITLE';
      p.inGamebreakerAura = p.active && this.gbActiveTeam === p.team && this.gbActiveLevel > 0;
    }
  }

  private triggerCallout(
    title: string,
    subtitle: string,
    tone: CalloutEvent['tone'],
    duration = 1.35,
    worldPos?: { x: number; y: number; z: number },
  ): void {
    this.callout = {
      id: this.calloutSeq++,
      title,
      subtitle,
      tone,
      timer: duration,
      duration,
      worldX: worldPos?.x,
      worldY: worldPos?.y,
      worldZ: worldPos?.z,
    };
  }

  private triggerHoopRim(side: -1 | 1, intensity: number): void {
    const hoop = side < 0 ? this.leftHoop : this.rightHoop;
    hoop.rimVel = intensity * 8.5;
    hoop.netWave = intensity * 1.4;
    hoop.netDir = side < 0 ? 1 : -1;
    hoop.backboardShake = intensity * 0.14;
  }

  private loop = (now: number) => {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000));
    this.lastNow = now;

    const frame = this.input.poll(rawDt);

    if (frame.mutePressed) {
      this.sound.toggleMute();
      this.pushSnapshot(true);
    }
    if (frame.controlsPressed) {
      this.showControls = !this.showControls;
      this.pushSnapshot(true);
    }
    if (frame.pausePressed && (this.phase === 'PLAYING' || this.phase === 'PAUSED')) {
      this.togglePause();
    }

    if (this.phase !== 'PAUSED') {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
        this.updateHoops(rawDt * 0.3);
        this.updateCamera(rawDt);
        this.lastRenderDt = rawDt * 0.12;
      } else {
        const dt = rawDt * this.timeScale;
        this.simTime += dt;
        this.lastRenderDt = dt;
        this.update(dt, rawDt, frame);
      }
    } else {
      this.lastRenderDt = 0.001;
    }

    this.render();

    if (now - this.lastHudPush > 45) {
      this.pushSnapshot(false);
      this.lastHudPush = now;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number, rawDt: number, input: ReturnType<InputManager['poll']>): void {
    // Decay shake, crowd hype, callouts, shot meter feedback
    this.shakeMag = Math.max(0, this.shakeMag - rawDt * 28);
    this.crowdHype = Math.max(0, this.crowdHype - rawDt * 0.48);

    if (this.callout) {
      this.callout.timer -= rawDt;
      if (this.callout.timer <= 0) this.callout = null;
    }
    if (this.shotMeter.feedbackTimer > 0) {
      this.shotMeter.feedbackTimer -= rawDt;
      if (this.shotMeter.feedbackTimer <= 0) {
        this.shotMeter.feedback = '';
      }
    }

    // Active Gamebreaker timer (Level 1)
    if (this.gbActiveTeam !== -1 && this.gbActiveLevel === 1 && this.phase === 'PLAYING') {
      this.gbTimer -= dt;
      this.sound.setIntensified(true);
      if (this.gbTimer <= 0) {
        this.endGamebreaker();
      }
    } else if (this.gbActiveLevel !== 2) {
      this.sound.setIntensified(false);
    }

    // Pending trick chain window
    if (this.pendingTrickPoints > 0 && this.phase === 'PLAYING') {
      this.trickBankTimer -= rawDt;
      if (this.trickBankTimer <= 0) {
        this.trickMultiplier = 1;
        this.trickComboLabel = '';
      }
    }

    this.effects.update(dt);
    this.updateHoops(dt);

    // Phase-specific flow
    if (this.phase === 'GAMEBREAKER_L2') {
      this.updateLevel2Sequence(rawDt);
      this.updateCamera(rawDt);
      return;
    }

    if (this.phase === 'SCORE_CELEBRATION') {
      this.stateTimer -= rawDt;
      this.timeScale = 1.0;
      for (const p of this.players) {
        if (p.y > 0) {
          p.y = Math.max(0, p.y + p.vy * dt);
          p.vy -= GRAVITY * dt;
        }
      }
      // Keep ball falling through net!
      if (this.ball.mode === 'SHOT' || this.ball.mode === 'DUNK') {
        this.ball.mode = 'LOOSE';
        this.ball.vx = (Math.random() - 0.5) * 1.4;
        this.ball.vy = -1.6;
        this.ball.vz = (Math.random() - 0.5) * 0.8;
      }
      updateBall(this.ball, this.players, dt, this.makeBallCallbacks());
      if (this.stateTimer <= 0) {
        const w = checkWinner(this.scores, this.getTargetScore());
        if (w !== -1) {
          this.winner = w;
          this.phase = 'GAMEOVER';
          this.triggerCallout(
            w === 0 ? 'RUCKER WINS!' : 'GAME OVER',
            `${this.scores[0]} — ${this.scores[1]}`,
            w === 0 ? 'gold' : 'crimson',
            3.0,
          );
          this.pushSnapshot(true);
        } else {
          this.setupInbound(this.inboundTeam, false);
          this.phase = 'INBOUND';
          this.stateTimer = 0.45;
        }
      }
      this.updateCamera(rawDt);
      return;
    }

    if (this.phase === 'INBOUND') {
      this.stateTimer -= rawDt;
      if (this.stateTimer <= 0) {
        this.phase = 'PLAYING';
      }
      this.updateCamera(rawDt);
      return;
    }

    if (this.phase === 'GAMEOVER') {
      this.updateCamera(rawDt);
      return;
    }

    // Active simulation: TITLE (attract mode) or PLAYING
    const isAttract = this.phase === 'TITLE';
    this.timeScale += (1.0 - this.timeScale) * Math.min(1, rawDt * 6);

    this.updateUserFlags();

    // Update each player
    for (const p of this.players) {
      if (!p.active) continue;
      if (p.trickCooldown > 0) p.trickCooldown = Math.max(0, p.trickCooldown - dt);
      if (p.stealCooldown > 0) p.stealCooldown = Math.max(0, p.stealCooldown - dt);
      if (p.cutTimer > 0) p.cutTimer = Math.max(0, p.cutTimer - dt);
      if (p.cutCooldown > 0) p.cutCooldown = Math.max(0, p.cutCooldown - dt);
      if (p.pumpFakeWindow > 0) p.pumpFakeWindow = Math.max(0, p.pumpFakeWindow - dt);
      if (p.highlightTimer > 0) p.highlightTimer = Math.max(0, p.highlightTimer - dt);

      // NBA Jam ON FIRE perk: unlimited turbo + blazing ember trail!
      if (p.isOnFire) {
        p.turbo = 100;
        if (Math.random() < dt * 22) {
          this.effects.emitFireTrail(p.x, p.y + 1.15, p.z, 1, p.team === 1);
        }
      }

      if (p.actionTimer > 0) {
        p.actionTimer = Math.max(0, p.actionTimer - dt);
      }

      if (p.action === 'dunk') {
        if (
          !isAttract &&
          p.isUserControlled &&
          !p.dunkScored &&
          input.trickPressed &&
          p.dunkStyle !== 'betweenLegs' &&
          p.dunkStyle !== 'spin360' &&
          p.dunkStyle !== 'gamebreaker'
        ) {
          p.dunkStyle = p.isSprinting ? 'betweenLegs' : 'spin360';
          this.pendingTrickPoints += 1400;
          this.stats.totalTrickPoints += 1400;
          this.trickMultiplier = Math.min(5, this.trickMultiplier + 1);
          this.trickComboLabel = p.dunkStyle === 'betweenLegs' ? 'BETWEEN THE LEGS' : 'MID-AIR 360°';
          this.trickBankTimer = 6.0;
          this.stats.maxTrickChain = Math.max(this.stats.maxTrickChain, this.trickMultiplier);
          this.triggerCallout(
            p.dunkStyle === 'betweenLegs' ? 'BETWEEN THE LEGS!' : '360° AIR TRICK!',
            '+1,400 STYLE',
            'gold',
            0.95,
            { x: p.x, y: p.y + 1.8, z: p.z },
          );
          this.sound.playSqueak();
        }
        this.updateDunkFlight(p, dt);
        continue;
      }

      if (p.action === 'stumble') {
        p.stumbleTimer -= dt;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= 0.88;
        p.vz *= 0.88;
        if (p.stumbleTimer <= 0) {
          p.action = 'idle';
        }
        continue;
      }

      // Gravity for jumps (shoot / block / oopCatch)
      if (p.y > 0 || p.vy > 0) {
        p.y += p.vy * dt;
        p.vy -= GRAVITY * dt;
        if (p.y <= 0) {
          p.y = 0;
          p.vy = 0;
          this.effects.emitFootDust(p.x, p.z, p.vx, 4);
          if (p.action === 'block' || p.action === 'shoot' || p.action === 'oopCatch') {
            p.action = 'idle';
          }
        }
      }

      if (!isAttract && p.isUserControlled) {
        this.applyUserControl(p, input, dt);
      } else {
        const ai = computeAIDecision(
          p,
          this.players,
          this.ball,
          this.possession,
          this.difficulty,
          this.gbMeter,
          isAttract,
          dt,
        );
        this.applyAIControl(p, ai, dt);
      }

      // Clamp players inside the cage
      p.x = Math.max(-HALF_LENGTH + 0.65, Math.min(HALF_LENGTH - 0.65, p.x));
      p.z = Math.max(-HALF_WIDTH + 0.55, Math.min(HALF_WIDTH - 0.55, p.z));
    }

    // Soft player-to-player separation so athletes NEVER clump or stack into a zombie mob!
    this.resolvePlayerSeparation();

    // Check active mid-air shot/dunk blocks
    this.checkMidAirBlocks();

    // Update ball
    updateBall(this.ball, this.players, dt, this.makeBallCallbacks());

    // Keep ball blazing when held by an ON FIRE player or Gamebreaker squad!
    const activeCarrier = this.ball.carrierIndex >= 0 ? this.players[this.ball.carrierIndex] : null;
    if (activeCarrier && (activeCarrier.isOnFire || this.gbActiveTeam === activeCarrier.team)) {
      this.ball.isFire = true;
    }

    // Fire trail particles on blazing ball / Gamebreaker / ON FIRE carrier
    if (
      this.ball.isFire ||
      (activeCarrier && (activeCarrier.isOnFire || this.gbActiveTeam === activeCarrier.team))
    ) {
      this.effects.emitFireTrail(this.ball.x, this.ball.y, this.ball.z, 2, this.ball.lastTouchTeam === 1);
    }

    // Alley-oop catch press check for user!
    if (
      !isAttract &&
      this.ball.mode === 'ALLEY_OOP' &&
      this.ball.oopCatchWindowOpen &&
      (input.shootJustPressed || input.shootDown)
    ) {
      this.ball.oopPressedInWindow = true;
    }

    // Shot meter screen anchor
    this.updateShotMeterAnchor();

    this.updateCamera(rawDt);
  }

  private applyUserControl(p: PlayerState, input: ReturnType<InputManager['poll']>, dt: number): void {
    // Allow quick switching on defense
    if (this.possession !== p.team && input.passPressed) {
      this.switchDefender();
      return;
    }

    // Trigger Gamebreaker with G / Enter / S!
    if (input.gamebreakerPressed && this.gbMeter[0] >= 100 && this.possession === 0) {
      this.activateGamebreaker(0);
      return;
    }

    const attackHoopX = HOOP_X;
    const distToHoop = Math.hypot(attackHoopX - p.x, p.z);

    // Hold-and-release jump shot meter
    if (p.hasBall && p.action === 'gather') {
      p.shotCharge = Math.min(1, p.shotCharge + dt * 1.38);
      if (input.shootJustReleased || p.shotCharge >= 1) {
        if (input.shootHoldTime < 0.14 && p.shotCharge < 0.25) {
          // Quick tap = pump fake!
          p.action = 'pumpFake';
          p.actionTimer = 0.34;
          p.actionDuration = 0.34;
          p.pumpFakeWindow = 0.55;
          p.shotCharge = 0;
          this.shotMeter.visible = false;
        } else {
          this.releaseJumpShot(p, attackHoopX);
        }
      }
      return;
    }

    // Movement
    const speedBase = 4.9 + (p.profile.ratings.speed - 70) * 0.055;
    const hotBonus = p.isOnFire || this.gbActiveTeam === p.team ? 1.2 : 1.0;
    const canSprint = input.turbo && (p.turbo > 4 || p.isOnFire);
    p.isSprinting = canSprint && (Math.abs(input.moveX) > 0.1 || Math.abs(input.moveZ) > 0.1);
    const speed = speedBase * (p.isSprinting ? 1.46 : 1.0) * hotBonus;

    const targetVx = input.moveX * speed;
    const targetVz = input.moveZ * speed * 0.85;
    const accel = Math.min(1, dt * 14);
    p.vx += (targetVx - p.vx) * accel;
    p.vz += (targetVz - p.vz) * accel;
    p.x += p.vx * dt;
    p.z += p.vz * dt;

    if (p.isOnFire) {
      p.turbo = 100;
    } else if (p.isSprinting) {
      p.turbo = Math.max(0, p.turbo - dt * 24);
    } else {
      p.turbo = Math.min(100, p.turbo + dt * 16);
    }

    const actualSpeed = Math.hypot(p.vx, p.vz);
    const moving = actualSpeed > 0.32;
    if (moving) {
      p.stridePhase += dt * (actualSpeed * 2.25);
      if (Math.abs(p.vx) > 0.55) p.facing = p.vx > 0 ? 1 : -1;
      if (p.actionTimer <= 0 && p.y <= 0.02) p.action = 'run';
    } else if (p.actionTimer <= 0 && p.y <= 0.02) {
      p.action = 'idle';
      if (p.hasBall) p.facing = 1;
    }

    // OFFENSE actions
    if (p.hasBall) {
      if (input.trickPressed && p.trickCooldown <= 0 && p.y <= 0.05) {
        this.performTrick(p, input.turbo);
        return;
      }

      if (input.passPressed) {
        const mates = this.players.filter((m) => m.active && m.team === 0 && m.index !== p.index);
        mates.sort((a, b) => b.x - a.x);
        const target = mates[0];
        if (target) {
          const isOop = input.turbo && Math.hypot(attackHoopX - target.x, target.z) < 7.8;
          launchPass(this.ball, p, target, isOop);
          if (isOop) {
            this.userControlIndex = target.index;
            const legend = CONTROL_LEGENDS[this.input.getPreset()];
            this.triggerCallout('ALLEY-OOP!', `PRESS ${legend.shootKey.toUpperCase()} TO SLAM!`, 'ice', 0.95, {
              x: target.x,
              y: 2.6,
              z: target.z,
            });
          } else {
            this.userControlIndex = target.index;
          }
          this.sound.playSqueak();
          return;
        }
      }

      if (input.shootJustPressed && p.y <= 0.05) {
        // NBA Jam free-throw-line soaring dunk launch range!
        const dunkRange = p.isSprinting || p.isOnFire ? 6.2 : 4.8;
        if (distToHoop <= dunkRange && p.x > 3.6) {
          this.startDunk(p, attackHoopX, false);
        } else {
          p.action = 'gather';
          p.actionTimer = 1.0;
          p.actionDuration = 1.0;
          p.shotCharge = 0.08;
          p.shotSweetSpot = isThreePointer(p.x, p.z, attackHoopX) ? 0.78 : 0.68;
          p.shotReleased = false;
          this.shotMeter.visible = true;
          this.shotMeter.sweetCenter = p.shotSweetSpot;
          this.shotMeter.sweetWidth = p.isOnFire ? 0.24 : p.profile.ratings.shot >= 90 ? 0.18 : 0.14;
        }
      }
      return;
    }

    // DEFENSE actions (Turbo + Trick/Steal = classic NBA Jam HARD SHOVE!)
    if (input.shootJustPressed && p.y <= 0.05) {
      this.startBlockJump(p);
    } else if (input.trickPressed && p.stealCooldown <= 0) {
      this.performStealAttempt(p, input.turbo);
    }
  }

  private applyAIControl(p: PlayerState, ai: ReturnType<typeof computeAIDecision>, dt: number): void {
    const speedBase = 4.2 + (p.profile.ratings.speed - 70) * 0.05;
    const gbBonus = this.gbActiveTeam === p.team ? 1.16 : 1.0;
    p.isSprinting = ai.turbo && p.turbo > 6;
    const speed = speedBase * (p.isSprinting ? 1.38 : 1.0) * gbBonus;

    const targetVx = ai.moveX * speed;
    const targetVz = ai.moveZ * speed * 0.85;
    const accel = Math.min(1, dt * 10);
    p.vx += (targetVx - p.vx) * accel;
    p.vz += (targetVz - p.vz) * accel;
    p.x += p.vx * dt;
    p.z += p.vz * dt;

    if (p.isSprinting) p.turbo = Math.max(0, p.turbo - dt * 18);
    else p.turbo = Math.min(100, p.turbo + dt * 14);

    const actualSpeed = Math.hypot(p.vx, p.vz);
    if (actualSpeed > 0.32) {
      p.stridePhase += dt * (actualSpeed * 2.22);
      if (this.possession !== p.team && this.isTightDefense(p)) {
        // Guarding closely: face the ball handler cleanly instead of spinning away!
        p.facing = this.ball.x >= p.x ? 1 : -1;
      } else if (Math.abs(p.vx) > 0.55) {
        p.facing = p.vx > 0 ? 1 : -1;
      }
      if (p.actionTimer <= 0 && p.y <= 0.02) p.action = 'run';
    } else if (p.actionTimer <= 0 && p.y <= 0.02) {
      p.action = 'idle';
      p.facing = this.possession !== p.team ? (this.ball.x >= p.x ? 1 : -1) : p.team === 0 ? 1 : -1;
    }

    if (ai.gamebreaker && this.gbMeter[p.team] >= 100 && p.hasBall) {
      this.activateGamebreaker(p.team);
      return;
    }
    if (ai.trick && p.hasBall && p.trickCooldown <= 0) {
      this.performTrick(p, ai.turbo);
      return;
    }
    if (ai.passToIndex >= 0 && p.hasBall) {
      const target = this.players[ai.passToIndex];
      if (target) {
        launchPass(this.ball, p, target, ai.alleyOop);
        return;
      }
    }
    if (ai.shoot && p.hasBall && p.y <= 0.05) {
      const attackHoopX = p.team === 0 ? HOOP_X : -HOOP_X;
      const dist = Math.hypot(attackHoopX - p.x, p.z);
      if (dist < 4.7) {
        this.startDunk(p, attackHoopX, false);
      } else {
        const isThree = isThreePointer(p.x, p.z, attackHoopX);
        const timingErr = 0.05 + Math.random() * 0.16;
        const contest = this.nearestDefenderDist(p);
        const chance = computeShotMakeChance(
          timingErr,
          contest,
          p.profile.ratings.shot,
          isThree,
          this.gbActiveTeam === p.team,
        );
        launchShot(
          this.ball,
          p,
          attackHoopX,
          Math.random() < chance,
          isThree ? 2 : 1,
          this.gbActiveTeam === p.team,
          1 - timingErr * 2,
        );
        this.sound.playSqueak();
      }
      return;
    }
    if (ai.block && p.y <= 0.05) {
      this.startBlockJump(p);
    } else if (ai.steal && p.stealCooldown <= 0) {
      this.performStealAttempt(p);
    }
  }

  private performTrick(p: PlayerState, turbo: boolean): void {
    const oppTeam: 0 | 1 = p.team === 0 ? 1 : 0;
    const pool = turbo ? TRICK_LIST : TRICK_LIST.slice(0, 4);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    p.trickType = chosen;
    p.action = 'trick';
    p.actionTimer = 0.42;
    p.actionDuration = 0.42;
    p.trickCooldown = 0.56;

    const isHeezay = chosen === 'heezay';
    this.sound.playTrick(isHeezay);
    this.sound.playSqueak();
    this.effects.emitSkidMark(p.x, p.z, p.facing);
    this.effects.emitFootDust(p.x, p.z, p.vx, 5);

    // Small lateral burst
    p.x += p.facing * 0.45;
    p.z += (Math.random() > 0.5 ? 1 : -1) * 0.35;

    // Check closest defender for ANKLE BREAKER!
    let victim: PlayerState | null = null;
    let bestDist = 3.1;
    for (const opp of this.players) {
      if (opp.team !== oppTeam || opp.action === 'stumble') continue;
      const d = Math.hypot(opp.x - p.x, opp.z - p.z);
      if (d < bestDist) {
        bestDist = d;
        victim = opp;
      }
    }

    if (victim) {
      const breakChance = (isHeezay ? 0.72 : 0.42) + (p.profile.ratings.handles - 75) * 0.01;
      const repeated = this.lastTrickType === chosen;
      this.lastTrickType = chosen;
      const award = computeTrickAward(TRICK_NAMES[chosen].pts, this.trickMultiplier, repeated);

      if (p.team === 0) {
        this.pendingTrickPoints += award;
        this.trickMultiplier = Math.min(5, this.trickMultiplier + 1);
        this.trickComboLabel = TRICK_NAMES[chosen].label;
        this.trickBankTimer = 6.0;
        this.stats.totalTrickPoints += award;
        this.stats.maxTrickChain = Math.max(this.stats.maxTrickChain, this.trickMultiplier);
      }

      if (Math.random() < breakChance) {
        victim.action = 'stumble';
        victim.stumbleTimer = 1.25;
        victim.vx = -p.facing * 3.4;
        victim.vz = (victim.z - p.z) * 1.4;
        this.stats.ankleBreakers[p.team] += 1;
        this.effects.emitAnkleBreaker(victim.x, victim.z);
        this.sound.playAnkleBreaker();
        this.hitStopTimer = 0.06;
        this.crowdHype = Math.max(this.crowdHype, 0.9);
        this.triggerCallout(
          isHeezay ? 'OFF THE HEEZAY!' : 'ANKLE BREAKER!',
          p.team === 0 ? `+${award.toLocaleString()} ×${this.trickMultiplier}` : victim.profile.name,
          isHeezay ? 'gold' : 'ice',
          1.25,
          { x: victim.x, y: 2.3, z: victim.z },
        );
      } else if (p.team === 0 && this.phase === 'PLAYING') {
        this.triggerCallout(
          TRICK_NAMES[chosen].label,
          `+${award.toLocaleString()}`,
          'gold',
          0.75,
          { x: p.x, y: 2.5, z: p.z },
        );
      }
    }
  }

  private startDunk(p: PlayerState, targetHoopX: number, fromOop: boolean): void {
    p.action = 'dunk';
    p.dunkStartX = p.x;
    p.dunkStartZ = p.z;
    p.dunkTargetHoopX = targetHoopX;
    p.dunkScored = false;
    p.facing = targetHoopX >= p.x ? 1 : -1;

    const isHot = p.isOnFire || this.gbActiveTeam === p.team;
    p.dunkStyle =
      this.gbActiveTeam === p.team
        ? 'gamebreaker'
        : p.isOnFire
          ? Math.random() > 0.45
            ? 'backboardShatter'
            : 'frontFlip'
          : fromOop
            ? 'selfOop'
            : DUNK_STYLES[Math.floor(Math.random() * DUNK_STYLES.length)];

    const isMega =
      p.dunkStyle === 'frontFlip' ||
      p.dunkStyle === 'backboardShatter' ||
      p.dunkStyle === 'gamebreaker' ||
      isHot;
    p.actionDuration = isMega ? 0.72 : fromOop ? 0.56 : 0.64;
    p.actionTimer = p.actionDuration;
    p.dunkPeakY = isMega ? 3.15 : fromOop ? 2.65 : 2.35;

    this.ball.mode = 'DUNK';
    this.ball.carrierIndex = p.index;
    this.ball.lastTouchTeam = p.team;
    this.ball.lastTouchIndex = p.index;
    this.ball.isFire = isHot || fromOop || isMega;
    this.sound.playSqueak();
    this.effects.emitSkidMark(p.x, p.z, p.facing);
    this.effects.emitFootDust(p.x, p.z, p.vx, 6);
  }

  private updateDunkFlight(p: PlayerState, dt: number): void {
    void dt;
    const t = Math.min(1, 1 - p.actionTimer / p.actionDuration);
    const rimLandingX = p.dunkTargetHoopX + (p.dunkTargetHoopX > 0 ? -0.45 : 0.45);
    p.x = p.dunkStartX + (rimLandingX - p.dunkStartX) * Math.min(1, t * 1.08);
    p.z = p.dunkStartZ + (0 - p.dunkStartZ) * Math.min(1, t * 1.08);
    p.y = Math.sin(t * Math.PI) * p.dunkPeakY;

    if (!p.dunkScored && t >= 0.78) {
      p.dunkScored = true;
      const isGB = this.gbActiveTeam === p.team;
      const isShatter = p.dunkStyle === 'backboardShatter' || (p.isOnFire && p.dunkStyle === 'frontFlip');
      const side: -1 | 1 = p.dunkTargetHoopX >= 0 ? 1 : -1;
      const hoop = side < 0 ? this.leftHoop : this.rightHoop;
      this.triggerHoopRim(side, isGB || isShatter ? 1.85 : 1.25);

      if (isShatter) {
        this.effects.emitGlassShatter(p.dunkTargetHoopX, RIM_Y + 0.35, 0);
        this.scene3D?.triggerGlassShatterBurst(p.dunkTargetHoopX);
        this.sound.playGlassShatter();
      } else {
        this.effects.emitDunkBurst(p.dunkTargetHoopX, RIM_Y, 0, isGB || p.isOnFire);
        this.scene3D?.triggerSlamBurst(p.dunkTargetHoopX, isGB || p.isOnFire);
        this.sound.playDunkBoom(isGB || p.isOnFire);
      }

      if (p.isOnFire || isGB || isShatter) {
        hoop.fireTimer = 5.5;
      }

      this.hitStopTimer = isGB || isShatter ? 0.095 : 0.06;
      this.shakeMag = isGB || isShatter ? 16 : 10;
      this.crowdHype = 1.0;
      this.stats.dunks[p.team] += 1;

      const label =
        isGB
          ? 'GAMEBREAKER SLAM!'
          : p.dunkStyle === 'backboardShatter'
            ? 'BOOMSHAKALAKA!'
            : p.dunkStyle === 'frontFlip'
              ? 'HELICOPTER JAM!'
              : p.dunkStyle === 'windmill'
                ? 'WINDMILL!'
                : p.dunkStyle === 'spin360'
                  ? '360° MONSTER JAM!'
                  : p.dunkStyle === 'betweenLegs'
                    ? 'BETWEEN THE LEGS!'
                    : p.dunkStyle === 'selfOop'
                      ? 'ALLEY-OOP!'
                      : 'TOMAHAWK!';

      if (this.phase === 'PLAYING') {
        if (p.dunkStyle === 'backboardShatter' || isGB) {
          this.sound.speakAnnouncer('Boomshakalaka!', true);
        } else if (p.dunkStyle === 'frontFlip') {
          this.sound.speakAnnouncer('Monster jam!');
        } else if (Math.random() < 0.65) {
          this.sound.speakAnnouncer('Boomshakalaka!');
        }
      }

      this.handleBucketScored(p.team, 1, isGB, p.dunkTargetHoopX, label, p.index);
    }

    if (p.actionTimer <= 0) {
      p.y = 0;
      p.action = 'idle';
      this.effects.emitFootDust(p.x, p.z, 0, 5);
    }
  }

  private releaseJumpShot(p: PlayerState, targetHoopX: number): void {
    const isThree = isThreePointer(p.x, p.z, targetHoopX);
    const err = Math.abs(p.shotCharge - p.shotSweetSpot);
    const contest = this.nearestDefenderDist(p);
    const isGB = this.gbActiveTeam === p.team;
    const chance = computeShotMakeChance(err, contest, p.profile.ratings.shot, isThree, isGB || p.isOnFire);
    const willMake = Math.random() < chance;

    this.shotMeter.visible = false;
    this.shotMeter.feedbackTimer = 0.85;
    if (err < 0.075) this.shotMeter.feedback = 'SPLASH!';
    else if (err < 0.14) this.shotMeter.feedback = 'GOOD';
    else if (p.shotCharge < p.shotSweetSpot) this.shotMeter.feedback = 'EARLY';
    else this.shotMeter.feedback = 'LATE';

    launchShot(this.ball, p, targetHoopX, willMake, isThree ? 2 : 1, isGB || p.isOnFire, 1 - err * 2);
    this.sound.playSqueak();
    this.effects.emitFootDust(p.x, p.z, p.vx, 3);
  }

  private startBlockJump(p: PlayerState): void {
    p.action = 'block';
    p.actionTimer = 0.48;
    p.actionDuration = 0.48;
    p.vy = 8.4 + (p.profile.ratings.block - 70) * 0.06;
    this.effects.emitFootDust(p.x, p.z, p.vx, 4);
  }

  private performStealAttempt(p: PlayerState, isShove = false): void {
    p.action = isShove ? 'shove' : 'steal';
    p.actionTimer = isShove ? 0.34 : 0.28;
    p.actionDuration = isShove ? 0.34 : 0.28;
    p.stealCooldown = isShove ? 0.65 : 0.7;
    this.effects.emitSkidMark(p.x, p.z, p.facing);

    const oppTeam: 0 | 1 = p.team === 0 ? 1 : 0;

    // Classic NBA Jam HARD SHOVE (Turbo + Trick/Steal on defense): sends nearby opponent flying with zero fouls!
    if (isShove) {
      let victim: PlayerState | null = null;
      let bestDist = 2.05;
      for (const o of this.players) {
        if (!o.active || o.team !== oppTeam || o.action === 'dunk' || o.action === 'stumble') continue;
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        if (d < bestDist) {
          bestDist = d;
          victim = o;
        }
      }
      if (victim) {
        const pushDir = victim.x >= p.x ? 1 : -1;
        p.facing = pushDir;
        victim.action = 'stumble';
        victim.stumbleTimer = 1.45;
        victim.vx = pushDir * 6.8;
        victim.vz = (victim.z - p.z) * 2.2;
        this.effects.emitShoveImpact(victim.x, 1.35, victim.z);
        this.sound.playShove();
        this.hitStopTimer = 0.055;
        this.shakeMag = 7;
        if (victim.hasBall) {
          this.stats.steals[p.team] += 1;
          setBallLoose(this.ball, this.players, pushDir * 3.8, 3.6, (Math.random() - 0.5) * 2.4, 0.22);
          if (this.gbActiveTeam === oppTeam) this.endGamebreaker();
          if (oppTeam === 0) this.wipePendingTricks();
        }
        if (this.phase === 'PLAYING') {
          this.triggerCallout('SHOVED!', 'NO FOULS ON THE BLACKTOP!', p.team === 0 ? 'gold' : 'crimson', 1.0, {
            x: victim.x,
            y: 2.3,
            z: victim.z,
          });
          this.sound.speakAnnouncer('Get out of here!');
        }
      }
      return;
    }

    const carrier = this.players.find((o) => o.active && o.team === oppTeam && o.hasBall);
    if (!carrier || carrier.action === 'dunk') return;

    const d = Math.hypot(carrier.x - p.x, carrier.z - p.z);
    if (d < 1.65) {
      const chance = 0.36 + (p.profile.ratings.speed - 75) * 0.008;
      if (Math.random() < chance) {
        carrier.hasBall = false;
        this.stats.steals[p.team] += 1;
        this.effects.emitAnkleBreaker(carrier.x, carrier.z);
        this.sound.playBlock();
        this.possession = p.team;
        p.hasBall = true;
        this.ball.mode = 'HELD';
        this.ball.carrierIndex = p.index;
        this.ball.lastTouchTeam = p.team;
        this.ball.lastTouchIndex = p.index;
        this.ball.isFire = p.isOnFire || this.gbActiveTeam === p.team;
        if (this.gbActiveTeam === oppTeam) this.endGamebreaker();
        if (p.team === 0) {
          this.userControlIndex = p.index;
        } else {
          this.wipePendingTricks();
        }
        this.triggerCallout('RIPPED!', `${p.profile.name} STEAL`, p.team === 0 ? 'gold' : 'crimson', 0.95, {
          x: p.x,
          y: 2.3,
          z: p.z,
        });
      }
    }
  }

  private checkMidAirBlocks(): void {
    if (this.ball.mode !== 'DUNK' && !(this.ball.mode === 'SHOT' && this.ball.shotTime < 0.25)) {
      return;
    }
    const shooterTeam = this.ball.lastTouchTeam;
    const oppTeam: 0 | 1 = shooterTeam === 0 ? 1 : 0;
    for (const def of this.players) {
      if (!def.active || def.team !== oppTeam || def.action !== 'block' || def.y < 0.35) continue;
      const d = Math.hypot(def.x - this.ball.x, def.z - this.ball.z);
      const dy = Math.abs(def.y + 2.2 - this.ball.y);
      if (d < 1.35 && dy < 1.25 && Math.random() < 0.58) {
        // MONSTER BLOCK!
        const dir = def.team === 0 ? 1 : -1;
        setBallLoose(this.ball, this.players, dir * 5.2, 4.2, (Math.random() - 0.5) * 3.5, 0.26);
        this.stats.blocks[def.team] += 1;
        this.effects.emitBlockSwat(def.x, def.y + 2.0, def.z);
        this.sound.playBlock();
        this.hitStopTimer = 0.075;
        this.shakeMag = 10;
        this.crowdHype = 0.95;
        if (this.gbActiveTeam === shooterTeam) this.endGamebreaker();
        if (shooterTeam === 0) this.wipePendingTricks();
        this.triggerCallout(
          'REJECTED!',
          `${def.profile.name} SWAT!`,
          def.team === 0 ? 'gold' : 'crimson',
          1.3,
          { x: def.x, y: 2.9, z: def.z },
        );
        if (this.phase === 'PLAYING') {
          this.sound.speakAnnouncer('Rejected!', true);
        }
        break;
      }
    }
  }

  private activateGamebreaker(team: 0 | 1): void {
    const isAttract = this.phase === 'TITLE';
    const isL2 = !isAttract && this.gbMeter[team] >= 200;
    this.gbMeter[team] = 0;
    this.gbActiveTeam = team;
    this.gbActiveLevel = isL2 ? 2 : 1;
    if (!isAttract) {
      this.stats.gamebreakers[team] += 1;
      this.sound.playGamebreaker();
      this.effects.triggerFlash(isL2 ? '#FF5964' : '#FFE066', 0.22);
    }
    this.crowdHype = 1.0;

    if (isL2) {
      this.phase = 'GAMEBREAKER_L2';
      this.l2Team = team;
      this.l2Timer = 0;
      this.l2Scored = false;
      this.l2BannerText = team === 0 ? 'RUCKER LEVEL 2 GAMEBREAKER!' : 'BLACKTOP LEVEL 2 GAMEBREAKER!';
      this.timeScale = 0.45;
      this.triggerCallout('LEVEL 2 GAMEBREAKER!', '+3 / -2 SWING!', 'gold', 2.0);
    } else {
      this.gbTimer = 14.0;
      if (!isAttract) {
        this.triggerCallout(
          'GAMEBREAKER LV.1!',
          '+2/-1 INSIDE · +3/-1 DEEP',
          team === 0 ? 'gold' : 'crimson',
          1.5,
        );
      }
    }
    if (!isAttract) this.pushSnapshot(true);
  }

  private updateLevel2Sequence(rawDt: number): void {
    this.l2Timer += rawDt;
    const t = Math.min(1, this.l2Timer / 2.2);
    const team = this.l2Team;
    const targetHoopX = team === 0 ? HOOP_X : -HOOP_X;
    const dir = team === 0 ? 1 : -1;
    const squad = this.players.filter((p) => p.team === team);
    const p1 = squad[1] || squad[0]; // guard
    const p2 = squad[0]; // finisher (Stretch / Bonafide)
    const p3 = squad[2] || squad[0]; // wing

    p1.x = -dir * 1.2 + dir * Math.min(0.4, t) * 4;
    p1.z = 0;
    p1.action = t < 0.35 ? 'trick' : 'celebrate';
    p1.trickType = 'heezay';

    p3.x = dir * 3.8;
    p3.z = -2.2;
    p3.action = 'pass';

    const dunkT = Math.max(0, Math.min(1, (t - 0.35) / 0.52));
    p2.x = dir * (2.5 + dunkT * 7.2);
    p2.z = 0;
    p2.y = Math.sin(dunkT * Math.PI) * 2.9;
    p2.facing = dir;
    p2.action = dunkT > 0 ? 'dunk' : 'run';
    p2.dunkStyle = 'gamebreaker';
    p2.actionDuration = 1;
    p2.actionTimer = Math.max(0, 1 - dunkT);
    p2.dunkScored = this.l2Scored;

    this.ball.mode = 'HELD';
    this.ball.carrierIndex = p2.index;
    this.ball.x = p2.x + dir * 0.4;
    this.ball.y = p2.y + 2.0;
    this.ball.z = 0;
    this.ball.isFire = true;
    this.effects.emitFireTrail(this.ball.x, this.ball.y, this.ball.z, 3, team === 1);

    if (!this.l2Scored && t >= 0.84) {
      this.l2Scored = true;
      p2.dunkScored = true;
      this.triggerHoopRim(dir as -1 | 1, 1.9);
      this.effects.emitDunkBurst(targetHoopX, RIM_Y, 0, true);
      this.sound.playDunkBoom(true);
      this.shakeMag = 18;
      this.handleBucketScored(team, 1, true, targetHoopX, 'UNSTOPPABLE! +3 / -2');
      this.timeScale = 1.0;
    }
  }

  private endGamebreaker(): void {
    this.gbActiveTeam = -1;
    this.gbActiveLevel = 0;
    this.gbTimer = 0;
    this.ball.isFire = false;
    this.sound.setIntensified(false);
    for (const p of this.players) p.inGamebreakerAura = false;
  }

  private wipePendingTricks(): void {
    this.pendingTrickPoints = 0;
    this.trickMultiplier = 1;
    this.trickComboLabel = '';
    this.trickBankTimer = 0;
  }

  private handleBucketScored(
    team: 0 | 1,
    basePoints: number,
    isGB: boolean,
    hoopX: number,
    customTitle?: string,
    scorerIndex?: number,
  ): void {
    if (this.phase === 'TITLE') {
      this.effects.emitSwish(hoopX, RIM_Y - 0.15, 0);
      this.crowdHype = Math.max(this.crowdHype, 0.7);
      if (isGB) this.endGamebreaker();
      this.setupInbound(team === 0 ? 1 : 0, false);
      return;
    }

    const level: 0 | 1 | 2 = isGB ? (this.gbActiveLevel === 2 ? 2 : 1) : 0;
    const delta = computeScoreDelta(basePoints, isGB, level);
    this.scores = applyScoreChange(this.scores, team, delta);

    if (basePoints >= 2) this.stats.twos[team] += 1;

    // Classic NBA JAM "HE'S HEATING UP!" (2 in a row) -> "HE'S ON FIRE!" (3 in a row) streak tracker!
    const sIdx = scorerIndex ?? this.ball.lastTouchIndex;
    const scorer = sIdx >= 0 ? this.players[sIdx] : null;
    let streakHeadline: string | null = null;
    let streakSub = '';
    for (const pl of this.players) {
      if (pl.team !== team) {
        // Opponent scoring immediately extinguishes the other team's fire!
        pl.streakCount = 0;
        pl.isHeatingUp = false;
        pl.isOnFire = false;
      } else if (scorer && pl.index !== scorer.index) {
        pl.streakCount = 0;
        pl.isHeatingUp = false;
        pl.isOnFire = false;
      }
    }
    if (scorer && scorer.team === team) {
      scorer.streakCount += 1;
      if (scorer.streakCount === 2) {
        scorer.isHeatingUp = true;
        scorer.isOnFire = false;
        streakHeadline = "HE'S HEATING UP!";
        streakSub = `${scorer.profile.name} · 2 STRAIGHT!`;
        this.sound.speakAnnouncer("He's heating up!", true);
      } else if (scorer.streakCount >= 3) {
        const justIgnited = !scorer.isOnFire;
        scorer.isHeatingUp = false;
        scorer.isOnFire = true;
        const hoop = hoopX >= 0 ? this.rightHoop : this.leftHoop;
        hoop.fireTimer = 6.0;
        if (justIgnited) {
          streakHeadline = "HE'S ON FIRE!";
          streakSub = `${scorer.profile.name} · UNLIMITED TURBO!`;
          this.sound.playOnFire();
          this.sound.speakAnnouncer("He's on fire!", true);
          this.effects.triggerFlash('#FF6B1A', 0.24);
        }
      }
    }

    // Cash pending trick points into Gamebreaker meter!
    if (team === 0) {
      this.gbMeter[0] = addGamebreakerFill(this.gbMeter[0], this.pendingTrickPoints, delta.add);
      this.wipePendingTricks();
    } else {
      this.gbMeter[1] = addGamebreakerFill(this.gbMeter[1], 1800, delta.add);
    }

    if (isGB) {
      const hoop = hoopX >= 0 ? this.rightHoop : this.leftHoop;
      hoop.fireTimer = 5.5;
      this.endGamebreaker();
    }

    if (!streakHeadline && !customTitle && basePoints >= 2) {
      this.sound.speakAnnouncer('From downtown!');
    }

    const subtitle =
      streakSub ||
      (delta.subtract > 0
        ? `+${delta.add} / -${delta.subtract} SWING!`
        : basePoints >= 2
          ? 'FROM DOWNTOWN (+2)'
          : `+${delta.add} PT`);

    this.triggerCallout(
      streakHeadline || customTitle || (basePoints >= 2 ? 'FROM DOWNTOWN!' : 'BUCKET!'),
      subtitle,
      team === 0 ? 'gold' : 'crimson',
      streakHeadline ? 1.65 : 1.35,
      { x: hoopX, y: RIM_Y + 0.5, z: 0 },
    );

    this.effects.emitSwish(hoopX, RIM_Y - 0.15, 0);
    this.inboundTeam = team === 0 ? 1 : 0;
    this.phase = 'SCORE_CELEBRATION';
    this.stateTimer = 1.25;
    this.pushSnapshot(true);
  }

  private makeBallCallbacks() {
    return {
      onDribble: () => {
        if (this.phase === 'PLAYING') {
          this.sound.playDribble();
        }
        this.effects.emitFootDust(this.ball.x, this.ball.z, 0, 2);
      },
      onPassCatch: (receiver: PlayerState, isAlleyOop: boolean) => {
        receiver.hasBall = true;
        this.possession = receiver.team;
        this.ball.carrierIndex = receiver.index;
        this.ball.lastTouchTeam = receiver.team;
        this.ball.lastTouchIndex = receiver.index;
        this.ball.isFire = receiver.isOnFire || this.gbActiveTeam === receiver.team;
        if (isAlleyOop) {
          const attackHoopX = receiver.team === 0 ? HOOP_X : -HOOP_X;
          const canSlam =
            this.ball.oopPressedInWindow ||
            receiver.team === 1 ||
            this.phase === 'TITLE' ||
            this.difficulty === 'rookie' ||
            this.difficulty === 'street';
          if (canSlam) {
            this.startDunk(receiver, attackHoopX, true);
          } else {
            this.ball.mode = 'HELD';
          }
        } else {
          this.ball.mode = 'HELD';
          this.sound.playDribble();
        }
      },
      onShotResult: (scored: boolean, value: number, isGB: boolean, team: 0 | 1, rimX: number) => {
        if (scored) {
          this.sound.playSwish(COURTS[this.courtId].netType === 'chain');
          this.crowdHype = Math.max(this.crowdHype, value >= 2 ? 0.9 : 0.65);
          this.handleBucketScored(team, value, isGB, rimX, undefined, this.ball.lastTouchIndex);
        } else {
          this.sound.playRimClang();
          if (team === 0 && this.gbActiveTeam === 0) this.endGamebreaker();
          if (team === 0) this.wipePendingTricks();
        }
      },
      onLoosePickup: (player: PlayerState) => {
        player.hasBall = true;
        this.possession = player.team;
        this.ball.mode = 'HELD';
        this.ball.carrierIndex = player.index;
        this.ball.lastTouchTeam = player.team;
        this.ball.lastTouchIndex = player.index;
        this.ball.isFire = player.isOnFire || this.gbActiveTeam === player.team;
        if (player.team === 0 && this.phase === 'PLAYING') {
          this.userControlIndex = player.index;
        }
        this.sound.playDribble();
      },
      onRimHit: (side: -1 | 1, intensity: number) => {
        this.triggerHoopRim(side, intensity);
      },
    };
  }

  private nearestDefenderDist(shooter: PlayerState): number {
    const oppTeam: 0 | 1 = shooter.team === 0 ? 1 : 0;
    let best = 99;
    for (const p of this.players) {
      if (!p.active || p.team !== oppTeam || p.action === 'stumble') continue;
      best = Math.min(best, Math.hypot(p.x - shooter.x, p.z - shooter.z));
    }
    return best;
  }

  private switchDefender(): void {
    const user = this.players[this.userControlIndex];
    const team0 = this.players.filter((p) => p.active && p.team === 0 && p.index !== user.index);
    const ballPos = { x: this.ball.x, z: this.ball.z };
    team0.sort(
      (a, b) =>
        Math.hypot(a.x - ballPos.x, a.z - ballPos.z) -
        Math.hypot(b.x - ballPos.x, b.z - ballPos.z),
    );
    if (team0[0]) this.userControlIndex = team0[0].index;
    this.updateUserFlags();
  }

  private updateHoops(dt: number): void {
    for (const h of [this.leftHoop, this.rightHoop]) {
      const spring = -h.rimFlex * 120 - h.rimVel * 11;
      h.rimVel += spring * dt;
      h.rimFlex += h.rimVel * dt;
      if (Math.abs(h.rimFlex) < 0.002 && Math.abs(h.rimVel) < 0.01) {
        h.rimFlex = 0;
        h.rimVel = 0;
      }
      h.netWave *= Math.pow(0.08, dt);
      h.backboardShake *= Math.pow(0.02, dt);
      if (h.fireTimer > 0) {
        h.fireTimer = Math.max(0, h.fireTimer - dt);
      }
    }
  }

  private updateCamera(rawDt: number): void {
    // Classic NBA Jam zoomed-in fast-break camera with smooth left-to-right panning!
    const lookAhead = this.possession === 0 ? 1.5 : -1.5;
    const targetX =
      this.phase === 'TITLE'
        ? Math.sin(this.simTime * 0.28) * 3.8
        : Math.max(-7.2, Math.min(7.2, this.ball.x * 0.72 + lookAhead));
    const targetZoom =
      this.phase === 'TITLE'
        ? 1.24
        : this.phase === 'GAMEBREAKER_L2'
          ? 1.56
          : this.ball.mode === 'DUNK'
            ? 1.52
            : 1.40;
    const focusY =
      this.ball.mode === 'DUNK' || this.phase === 'GAMEBREAKER_L2'
        ? Math.min(2.6, this.ball.y * 0.72)
        : this.ball.mode === 'SHOT'
          ? Math.min(1.4, Math.max(0, this.ball.y - 2.0) * 0.45)
          : 0;

    this.proj.camX += (targetX - this.proj.camX) * Math.min(1, rawDt * 4.8);
    this.proj.camZoom += (targetZoom - this.proj.camZoom) * Math.min(1, rawDt * 4.6);
    this.proj.camFocusY += (focusY - this.proj.camFocusY) * Math.min(1, rawDt * 5.2);
    this.proj.shakeX = (Math.random() - 0.5) * this.shakeMag * 1.6;
    this.proj.shakeY = (Math.random() - 0.5) * this.shakeMag * 1.6;
  }

  private updateShotMeterAnchor(): void {
    const shooter = this.players[this.userControlIndex];
    if (shooter && shooter.action === 'gather') {
      this.shotMeter.visible = true;
      this.shotMeter.value = shooter.shotCharge;
      let px: number;
      let py: number;
      if (this.scene3D?.isReady()) {
        const s3 = this.scene3D.projectWorldToScreen(
          shooter.x + shooter.facing * 0.72,
          shooter.y + 1.65,
          shooter.z,
        );
        px = s3.x;
        py = s3.y;
      } else {
        const pt = this.proj.project(shooter.x + shooter.facing * 0.9, shooter.y + 1.85, shooter.z);
        px = this.viewOffX + pt.x * this.viewScale;
        py = this.viewOffY + pt.y * this.viewScale;
      }
      this.shotMeter.screenX = Math.max(12, Math.min(88, (px / Math.max(1, window.innerWidth)) * 100));
      this.shotMeter.screenY = Math.max(16, Math.min(78, (py / Math.max(1, window.innerHeight)) * 100));
    } else {
      this.shotMeter.visible = false;
    }
  }

  private resolvePlayerSeparation(): void {
    const active = this.players.filter((p) => p.active && p.action !== 'dunk' && p.y < 0.35);
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        const minDist = a.team === b.team ? 1.35 : 1.18;
        if (dist < minDist) {
          const nx = dist > 0.001 ? dx / dist : a.team === 0 ? 1 : -1;
          const nz = dist > 0.001 ? dz / dist : i % 2 === 0 ? 0.6 : -0.6;
          const push = (minDist - dist) * 0.45;
          a.x = Math.max(-HALF_LENGTH + 0.65, Math.min(HALF_LENGTH - 0.65, a.x - nx * push));
          a.z = Math.max(-HALF_WIDTH + 0.55, Math.min(HALF_WIDTH - 0.55, a.z - nz * push));
          b.x = Math.max(-HALF_LENGTH + 0.65, Math.min(HALF_LENGTH - 0.65, b.x + nx * push));
          b.z = Math.max(-HALF_WIDTH + 0.55, Math.min(HALF_WIDTH - 0.55, b.z + nz * push));
        }
      }
    }
  }

  /**
   * Returns true only when a defender is tightly guarding nearby (or holding ground).
   * When chasing a fast break (>2.7m from mark/ball at sprint speed), defenders sprint
   * naturally with the full 16-frame athletic run stride instead of shuffling!
   */
  private isTightDefense(p: PlayerState): boolean {
    if (this.possession === p.team || p.hasBall) return false;
    const speed = Math.hypot(p.vx, p.vz);
    if (speed < 2.2) return true;
    const mark = this.players[p.defendTargetIndex];
    const distMark = mark && mark.active ? Math.hypot(mark.x - p.x, mark.z - p.z) : 99;
    const distBall = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
    return Math.min(distMark, distBall) < 2.75;
  }

  private render(): void {
    const ctx = this.ctx;
    const theme = COURTS[this.courtId];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (this.scene3D?.isReady()) {
      this.scene3D.renderFrame({
        courtId: this.courtId,
        phase: this.phase,
        players: this.players,
        ball: this.ball,
        leftHoop: this.leftHoop,
        rightHoop: this.rightHoop,
        possession: this.possession,
        gbActiveTeam: this.gbActiveTeam,
        bigHeadMode: this.bigHeadMode,
        crowdHype: this.crowdHype,
        shakeMag: this.shakeMag,
        simTime: this.simTime,
        dt: this.lastRenderDt,
        isTightDefense: (p) => this.isTightDefense(p),
      });

      // Transparent 2D broadcast overlay (speed lines, user badge, rooftop rain, comic callouts, flash!)
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      // Draw crisp user-controlled player badge floating cleanly above their 3D head
      if (this.phase !== 'TITLE') {
        const ctrl = this.players[this.userControlIndex];
        if (ctrl && ctrl.active) {
          const headH = (ctrl.action === 'dunk' ? Math.min(1.52, ctrl.y * 0.56) : ctrl.y * 0.76) +
            (this.bigHeadMode ? 2.55 : 2.3);
          const pos = this.scene3D.projectWorldToScreen(ctrl.x, headH, ctrl.z);
          if (pos.visible) {
            const label = `${ctrl.profile.name} #${ctrl.profile.number}`;
            ctx.font = '800 13px "Space Grotesk", system-ui, sans-serif';
            const tw = ctx.measureText(label).width + 16;
            const bx = Math.max(8, Math.min(window.innerWidth - tw - 8, pos.x - tw * 0.5));
            const by = Math.max(58, Math.min(window.innerHeight - 64, pos.y - 22));
            ctx.fillStyle = ctrl.isOnFire ? '#ff5a12' : '#f5b52e';
            ctx.strokeStyle = '#0d0e14';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.roundRect(bx, by, tw, 22, 5);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#0d0e14';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, bx + tw * 0.5, by + 11.5);
          }
        }
      }

      ctx.translate(this.viewOffX, this.viewOffY);
      ctx.scale(this.viewScale, this.viewScale);
      if (this.ball.mode === 'DUNK' || this.phase === 'GAMEBREAKER_L2') {
        const dir = this.ball.lastTouchTeam === 0 ? 1 : -1;
        this.effects.drawSpeedLines(ctx, this.phase === 'GAMEBREAKER_L2' ? 0.85 : 0.45, dir);
      }
      if (theme.hasRain) this.effects.drawRain(ctx, this.simTime);
      if (this.phase !== 'TITLE') {
        this.effects.drawCallout(ctx, this.proj, this.callout);
      }
      this.effects.drawFlash(ctx);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = theme.skyTop;
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

    ctx.translate(this.viewOffX, this.viewOffY);
    ctx.scale(this.viewScale, this.viewScale);

    // 1. Real painted court background with subtle dynamic floodlight flares
    drawCourtBackground(ctx, theme, this.ht, this.proj, this.simTime, this.crowdHype, this.assets);

    // 2. Speed lines on turbo dunk / Gamebreaker!
    if (this.ball.mode === 'DUNK' || this.phase === 'GAMEBREAKER_L2') {
      const dir = this.ball.lastTouchTeam === 0 ? 1 : -1;
      this.effects.drawSpeedLines(ctx, this.phase === 'GAMEBREAKER_L2' ? 0.85 : 0.45, dir);
    }

    // 3. Ground sneaker skid marks, shockwaves + Alley-Oop lob arc
    this.effects.drawGroundEffects(ctx, this.proj, theme);
    if (this.ball.mode === 'ALLEY_OOP' && this.ball.passTargetIndex >= 0) {
      const tgt = this.players[this.ball.passTargetIndex];
      this.effects.drawAlleyOopArc(
        ctx,
        this.proj,
        this.ball.passFromX,
        this.ball.passFromY,
        this.ball.passFromZ,
        tgt.x,
        RIM_Y - 0.1,
        tgt.z,
        this.simTime,
      );
    }

    // 4. Split Painted Gooseneck Hoops Back (drawn behind players/ball)
    drawHoopBack(ctx, theme, this.proj, -1, this.leftHoop, this.assets);
    drawHoopBack(ctx, theme, this.proj, 1, this.rightHoop, this.assets);

    // 5. Depth-sorted 116-frame cel-shaded 3D-mocap players (+ Big Head Mode) + live 3D-hand-tracked basketball
    type DrawItem = { z: number; draw: () => void };
    const items: DrawItem[] = [];
    for (const p of this.players) {
      if (!p.active) continue;
      const tightDef = this.isTightDefense(p);
      items.push({
        z: p.z,
        draw: () =>
          drawPlayer(
            ctx,
            theme,
            this.proj,
            p,
            this.simTime,
            this.gbActiveTeam === p.team,
            this.assets,
            tightDef,
            this.bigHeadMode,
          ),
      });
    }

    const carrier = this.ball.carrierIndex >= 0 ? this.players[this.ball.carrierIndex] : null;
    items.push({
      z: carrier && (this.ball.mode === 'HELD' || this.ball.mode === 'DUNK') ? carrier.z + 0.08 : this.ball.z + 0.08,
      draw: () => {
        const bp = this.proj.project(this.ball.x, this.ball.y, this.ball.z);
        const ground = this.proj.project(this.ball.x, 0, this.ball.z);
        let drawX = bp.x;
        let drawY = bp.y;
        let ballScale = bp.scale;
        let shadowX = ground.x;
        let shadowY = ground.y;
        let floorProximity = this.ball.y < 0.26 ? Math.max(0, 1 - (this.ball.y - 0.12) / 0.14) : 0;

        if (carrier && (this.ball.mode === 'HELD' || this.ball.mode === 'DUNK')) {
          const hand = getPlayerHandScreenPos(
            this.proj,
            carrier,
            this.simTime,
            this.assets,
            this.possession !== carrier.team,
          );
          if (hand) {
            const cGround = this.proj.project(carrier.x, 0, carrier.z);
            ballScale = cGround.scale;
            if (shouldLockBallToHand(carrier)) {
              drawX = hand.x;
              drawY = hand.y;
              shadowX = hand.x;
              shadowY = cGround.y;
              floorProximity = 0;
            } else {
              // Crisp gravity-parabola bounce between asphalt floor and exact 3D hand!
              const floorY = cGround.y - 14.5 * cGround.scale;
              const u = (((carrier.dribblePhase % Math.PI) + Math.PI) % Math.PI) / Math.PI;
              const parabola = 1 - Math.pow(2 * u - 1, 2);
              const crossOffset =
                carrier.action === 'trick' && carrier.actionDuration > 0
                  ? -Math.sin((1 - carrier.actionTimer / carrier.actionDuration) * Math.PI) *
                    carrier.facing *
                    22 *
                    cGround.scale
                  : 0;
              drawX = hand.x + carrier.facing * 5 * cGround.scale + crossOffset;
              const peakY = Math.min(floorY - 24 * cGround.scale, hand.y + 4 * cGround.scale);
              drawY = floorY + (peakY - floorY) * parabola;
              shadowX = drawX;
              shadowY = cGround.y + 2 * cGround.scale;
              floorProximity = Math.max(0, 1 - parabola / 0.18);
            }
          }
        }

        const heightAboveFloor = Math.max(0, (shadowY - drawY) / Math.max(0.25, ballScale * 80));
        const airScale = Math.max(0.45, 1 - heightAboveFloor * 0.18);
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.ellipse(shadowX, shadowY, 14 * ballScale * airScale, 4 * ballScale * airScale, 0, 0, Math.PI * 2);
        ctx.fill();

        const sqX = 1 + floorProximity * 0.16;
        const sqY = 1 - floorProximity * 0.14;
        drawComicBall(ctx, drawX, drawY, 16.5 * ballScale, this.ball.spin, this.ball.isFire, theme.inkColor, sqX, sqY);
      },
    });
    items.sort((a, b) => a.z - b.z);
    for (const item of items) item.draw();

    // 6. Split Hoops Front (ball drops inside metallic chain-link / nylon net + burning flames!)
    drawHoopFront(ctx, theme, this.proj, -1, this.leftHoop, this.assets);
    drawHoopFront(ctx, theme, this.proj, 1, this.rightHoop, this.assets);

    // 7. Particles, Rooftop rain, Starburst Callout, Comic Flash
    this.effects.drawParticles(ctx, this.proj, theme);
    if (theme.hasRain) this.effects.drawRain(ctx, this.simTime);
    if (this.phase !== 'TITLE') {
      this.effects.drawCallout(ctx, this.proj, this.callout);
    }
    this.effects.drawFlash(ctx);

    ctx.restore();
  }

  private pushSnapshot(force: boolean): void {
    void force;
    const ctrl = this.players[this.userControlIndex] || this.players[1];
    const firePlayer = this.players.find((p) => p.active && p.isOnFire) ?? null;
    this.onSnapshot({
      phase: this.phase,
      courtId: this.courtId,
      difficulty: this.difficulty,
      gameMode: this.gameMode,
      squadSize: this.squadSize,
      bigHeadMode: this.bigHeadMode,
      controlPreset: this.input.getPreset(),
      targetScore: this.getTargetScore(),
      audioMuted: this.sound.isMuted,
      showControls: this.showControls,
      scores: [this.scores[0], this.scores[1]],
      possession: this.possession,
      gbMeter: [this.gbMeter[0], this.gbMeter[1]],
      gbActiveTeam: this.gbActiveTeam,
      gbActiveLevel: this.gbActiveLevel,
      gbTimer: this.gbTimer,
      firePlayerName: firePlayer ? firePlayer.profile.name : '',
      fireTeam: firePlayer ? firePlayer.team : -1,
      pendingTrickPoints: this.pendingTrickPoints,
      trickMultiplier: this.trickMultiplier,
      trickComboLabel: this.trickComboLabel,
      trickBankTimer: this.trickBankTimer,
      controlledPlayer: {
        name: ctrl.profile.name,
        number: ctrl.profile.number,
        role: ctrl.profile.role,
        turbo: Math.round(ctrl.turbo),
        hasBall: ctrl.hasBall,
        onOffense: this.possession === 0,
        inOopWindow: this.ball.mode === 'ALLEY_OOP' && this.ball.oopCatchWindowOpen,
        streakCount: ctrl.streakCount,
        isHeatingUp: ctrl.isHeatingUp,
        isOnFire: ctrl.isOnFire,
      },
      callout: this.callout ? { ...this.callout } : null,
      shotMeter: { ...this.shotMeter },
      stats: {
        dunks: [...this.stats.dunks] as [number, number],
        ankleBreakers: [...this.stats.ankleBreakers] as [number, number],
        blocks: [...this.stats.blocks] as [number, number],
        steals: [...this.stats.steals] as [number, number],
        twos: [...this.stats.twos] as [number, number],
        gamebreakers: [...this.stats.gamebreakers] as [number, number],
        maxTrickChain: this.stats.maxTrickChain,
        totalTrickPoints: this.stats.totalTrickPoints,
      },
      winner: this.winner,
      l2BannerText: this.l2BannerText,
    });
  }
}
