import { SoundEngine } from '../audio';
import {
  addGamebreakerFill,
  applyScoreChange,
  checkWinner,
  computeScoreDelta,
  computeShotMakeChance,
  computeTrickAward,
} from '../rulesCore';
import { StageV4 } from './StageV4';
import {
  BALL_R,
  type BallV4,
  COURT_BACK_Z,
  COURT_FRONT_Z,
  COURT_HALF_W,
  type DifficultyV4,
  type DunkKind,
  type FloatingTagV4,
  GRAVITY_V4,
  type HudCalloutV4,
  type PhaseV4,
  type PlayerV4,
  RIM_X,
  RIM_Y,
  RIM_Z,
  ROSTER_V4,
  type SnapshotV4,
  type SquadMode,
  THREE_ARC_R,
  type TargetScore,
  type TrickKind,
  type VenueId,
} from './typesV4';

const TRICK_POOL: Array<{ kind: TrickKind; label: string; pts: number }> = [
  { kind: 'crossover', label: 'KILLER CROSS', pts: 1500 },
  { kind: 'behindBack', label: 'BEHIND THE BACK', pts: 2000 },
  { kind: 'spin', label: 'TORNADO SPIN', pts: 2400 },
  { kind: 'heezay', label: 'OFF THE HEEZAY', pts: 3500 },
];

const DUNK_POOL: DunkKind[] = ['tomahawk', 'windmill', 'spin360', 'betweenLegs', 'twoHand'];

function createBall(): BallV4 {
  return {
    mode: 'HELD',
    x: 0,
    y: 1.0,
    z: 7.4,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: 0,
    lastTouchTeam: 0,
    lastTouchIdx: 0,
    passTarget: -1,
    passFromX: 0,
    passFromY: 1,
    passFromZ: 7.4,
    passTimer: 0,
    passDuration: 0.35,
    shotWillMake: true,
    shotValue: 1,
    shotIsGB: false,
    shotGrade: 'good',
    shotTime: 0,
    shotFlight: 0.9,
    shotRimChecked: false,
    shotScored: false,
    oopWindowOpen: false,
    oopPressed: false,
    isFire: false,
    looseCooldown: 0,
  };
}

export class EngineV4 {
  private stage: StageV4;
  private sound = new SoundEngine();
  private onSnapshot: (s: SnapshotV4) => void;

  private rafId = 0;
  private lastTs = 0;
  private simTime = 0;
  private timeScale = 1.0;
  private hitStop = 0;
  private shakeMag = 0;
  private crowdHype = 0.28;
  private celebTimer = 0;

  private phase: PhaseV4 = 'TITLE';
  private venue: VenueId = 'rucker';
  private squad: SquadMode = 3;
  private difficulty: DifficultyV4 = 'street';
  private targetScore: TargetScore = 21;
  private bigHead = false;

  private players: PlayerV4[] = [];
  private ball: BallV4 = createBall();
  private scores: [number, number] = [0, 0];
  private possession: 0 | 1 = 0;
  private needClear = false;
  private gbMeter: [number, number] = [0, 0];
  private gbActiveTeam: -1 | 0 | 1 = -1;
  private userIdx = 0;

  private pendingStyle = 0;
  private comboMult = 1;
  private comboLabel = '';
  private comboTimer = 0;
  private lastTrickKind: TrickKind | null = null;
  private calloutId = 1;
  private callouts: HudCalloutV4[] = [];
  private bigSlam: { key: 'ankles' | 'poster' | 'block' | 'gamebreaker' | 'oop'; id: number } | null = null;
  private bigSlamTimer = 0;
  private winner: -1 | 0 | 1 = -1;
  private stats = {
    dunks: [0, 0] as [number, number],
    ankles: [0, 0] as [number, number],
    blocks: [0, 0] as [number, number],
    steals: [0, 0] as [number, number],
    threes: [0, 0] as [number, number],
  };

  // Input state (supports BOTH Arrows + Z/X/C and WASD + Q/Space/E simultaneously!)
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private shootDownPrev = false;
  private shootHoldTime = 0;
  private passDownPrev = false;
  private passHoldTime = 0;

  private headPositions = new Map<string, { x: number; y: number; z: number }>();
  private hudThrottle = 0;

  constructor(canvas: HTMLCanvasElement, onSnapshot: (s: SnapshotV4) => void) {
    this.onSnapshot = onSnapshot;
    this.stage = new StageV4(canvas);
    this.initPlayers();
    this.applySquadFlags();
    this.setupCheckBall(0);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);

    this.pushSnapshot(true);
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'KeyZ',
        'KeyX',
        'KeyC',
        'KeyQ',
        'KeyE',
        'KeyF',
        'KeyG',
      ].includes(code)
    ) {
      e.preventDefault();
    }
    if (!this.keys.has(code)) this.justPressed.add(code);
    this.keys.add(code);

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'PLAYING' || this.phase === 'PAUSED') this.togglePause();
    } else if (code === 'KeyM') {
      this.toggleMute();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleResize = (): void => {
    this.stage.resize(window.innerWidth, window.innerHeight);
  };

  setVenue(v: VenueId): void {
    this.venue = v;
    this.pushSnapshot(true);
  }

  setSquad(s: SquadMode): void {
    this.squad = s;
    this.applySquadFlags();
    this.setupCheckBall(0);
    this.pushSnapshot(true);
  }

  setDifficulty(d: DifficultyV4): void {
    this.difficulty = d;
    this.pushSnapshot(true);
  }

  setTargetScore(t: TargetScore): void {
    this.targetScore = t;
    this.pushSnapshot(true);
  }

  toggleBigHead(): void {
    this.bigHead = !this.bigHead;
    this.pushSnapshot(true);
  }

  toggleMute(): void {
    this.sound.toggleMute();
    this.pushSnapshot(true);
  }

  togglePause(): void {
    if (this.phase === 'PLAYING') this.phase = 'PAUSED';
    else if (this.phase === 'PAUSED') this.phase = 'PLAYING';
    this.pushSnapshot(true);
  }

  returnToTitle(): void {
    this.phase = 'TITLE';
    this.winner = -1;
    this.scores = [0, 0];
    this.gbMeter = [0, 0];
    this.gbActiveTeam = -1;
    this.setupCheckBall(0);
    this.pushSnapshot(true);
  }

  startMatch(): void {
    this.sound.unlock();
    this.scores = [0, 0];
    this.gbMeter = [0, 0];
    this.gbActiveTeam = -1;
    this.pendingStyle = 0;
    this.comboMult = 1;
    this.comboLabel = '';
    this.callouts = [];
    this.bigSlam = null;
    this.winner = -1;
    this.stats = {
      dunks: [0, 0],
      ankles: [0, 0],
      blocks: [0, 0],
      steals: [0, 0],
      threes: [0, 0],
    };
    this.applySquadFlags();
    this.phase = 'PLAYING';
    this.setupCheckBall(0);
    this.addCallout('CHECK BALL!', `${this.squad}V${this.squad} · FIRST TO ${this.targetScore}`, true);
    this.pushSnapshot(true);
  }

  private initPlayers(): void {
    this.players = ROSTER_V4.map((def, index) => ({
      def,
      index,
      team: def.team,
      active: true,
      x: 0,
      y: 0,
      z: 7.4,
      vx: 0,
      vy: 0,
      vz: 0,
      facingYaw: def.team === 0 ? Math.PI : 0,
      turbo: 100,
      isSprinting: false,
      hasBall: false,
      action: 'idle',
      actionTimer: 0,
      actionDuration: 0,
      trickKind: 'crossover',
      trickCooldown: 0,
      dunkKind: 'tomahawk',
      dunkStartX: 0,
      dunkStartZ: 0,
      dunkPeakY: 2.35,
      dunkScored: false,
      stumbleTimer: 0,
      stealCooldown: 0,
      shotCharge: 0,
      shotSweetSpot: 0.72,
      dribblePhase: index * 0.9,
      defendIdx: def.team === 0 ? index + 3 : index - 3,
      isUser: index === 0,
      isPassTarget: false,
      isOnFire: false,
      streak: 0,
    }));
  }

  private applySquadFlags(): void {
    // 1v1: Silk(0) vs Bonafide(3)
    // 2v2: Silk(0), Stretch(1) vs Bonafide(3), Trey(4)
    // 3v3: All 6 Legends!
    for (const p of this.players) {
      const slot = p.index % 3;
      p.active = slot < this.squad;
      p.defendIdx = p.team === 0 ? p.index + 3 : p.index - 3;
    }
  }

  private setupCheckBall(offenseTeam: 0 | 1): void {
    this.possession = offenseTeam;
    this.needClear = false;

    const offSpots: Array<[number, number]> = [
      [0.0, 7.3], // Handler top of arc
      [-4.1, 4.9], // Left wing
      [4.2, 4.6], // Right wing
    ];
    const defSpots: Array<[number, number]> = [
      [0.0, 5.1], // On-ball defender
      [-2.8, 3.6], // Help left
      [2.9, 3.4], // Help right
    ];

    for (const p of this.players) {
      const slot = p.index % 3;
      const [bx, bz] = p.team === offenseTeam ? offSpots[slot] : defSpots[slot];
      p.x = bx;
      p.y = 0;
      p.z = bz;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.facingYaw = p.team === offenseTeam ? Math.PI : 0;
      p.hasBall = false;
      p.action = 'idle';
      p.actionTimer = 0;
      p.actionDuration = 0;
      p.stumbleTimer = 0;
      p.shotCharge = 0;
      p.turbo = p.isOnFire ? 100 : Math.min(100, p.turbo + 40);
    }

    const handlerIdx = offenseTeam === 0 ? 0 : 3;
    const h = this.players[handlerIdx];
    h.hasBall = true;
    this.ball = createBall();
    this.ball.owner = handlerIdx;
    this.ball.lastTouchTeam = offenseTeam;
    this.ball.lastTouchIdx = handlerIdx;
    this.ball.x = h.x;
    this.ball.y = 1.05;
    this.ball.z = h.z - 0.35;
    this.ball.isFire = h.isOnFire || this.gbActiveTeam === offenseTeam;

    this.userIdx = 0;
    this.updateUserFlags();
    this.stage.snapAnimators();
  }

  private updateUserFlags(): void {
    if (!this.players[this.userIdx]?.active || this.players[this.userIdx].team !== 0) {
      this.userIdx = 0;
    }
    let bestTarget = -1;
    const me = this.players[this.userIdx];
    if (this.possession === 0 && me?.hasBall) {
      const mates = this.players.filter((p) => p.active && p.team === 0 && p.index !== this.userIdx);
      if (mates.length) {
        // Pick teammate closest to the basket / most open!
        mates.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
        bestTarget = mates[0].index;
      }
    }
    for (const p of this.players) {
      p.isUser = p.active && p.index === this.userIdx;
      p.isPassTarget = p.active && p.index === bestTarget && this.phase === 'PLAYING';
    }
  }

  private addCallout(
    title: string,
    subtitle = '',
    hot = false,
    bigKey?: 'ankles' | 'poster' | 'block' | 'gamebreaker' | 'oop',
  ): void {
    if (this.phase === 'TITLE') return;
    const id = this.calloutId++;
    this.callouts.unshift({ id, title, subtitle, hot, bigKey, timer: 2.2 });
    if (this.callouts.length > 3) this.callouts.pop();
    if (bigKey) {
      this.bigSlam = { key: bigKey, id };
      this.bigSlamTimer = 1.25;
    }
  }

  private isOutsideThreeArc(x: number, z: number): boolean {
    return Math.hypot(x - RIM_X, z - RIM_Z) >= THREE_ARC_R - 0.15;
  }

  private loop = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    if (this.phase === 'PAUSED' || this.phase === 'GAMEOVER') {
      this.renderScene(0.001);
      return;
    }

    // Dramatic slow-motion dunk ramp + rim impact hit-stop (just like Street Hoops & NBA Street!)
    if (this.hitStop > 0) {
      this.hitStop -= rawDt;
      this.shakeMag = Math.max(0, this.shakeMag - rawDt * 24);
      this.renderScene(rawDt * 0.08);
      return;
    }

    const activeDunker = this.players.find((p) => p.active && p.action === 'dunk');
    let wantScale = 1.0;
    if (activeDunker) {
      const u = 1 - activeDunker.actionTimer / Math.max(0.01, activeDunker.actionDuration);
      if (u > 0.25 && u < 0.8) wantScale = activeDunker.isUser ? 0.48 : 0.62;
    }
    this.timeScale += (wantScale - this.timeScale) * (1 - Math.exp(-rawDt * (wantScale < this.timeScale ? 18 : 7)));
    const dt = rawDt * this.timeScale;
    this.simTime += dt;

    this.stepSimulation(dt, rawDt);
    this.renderScene(dt);
    this.justPressed.clear();

    this.hudThrottle += rawDt;
    if (this.hudThrottle >= 0.04) {
      this.hudThrottle = 0;
      this.pushSnapshot(false);
    }
  };

  private pollInput(rawDt: number) {
    let mx = 0;
    let mz = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) mx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) mx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) mz -= 1; // forward INTO the hoop!
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) mz += 1; // back out past the arc!
    const ml = Math.hypot(mx, mz);
    if (ml > 1) {
      mx /= ml;
      mz /= ml;
    }

    const turbo = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const shootDown = this.keys.has('KeyX') || this.keys.has('Space');
    const shootJustPressed = shootDown && !this.shootDownPrev;
    const shootJustReleased = !shootDown && this.shootDownPrev;
    if (shootDown) this.shootHoldTime += rawDt;
    const holdTimeOut = this.shootHoldTime;
    if (!shootDown) this.shootHoldTime = 0;
    this.shootDownPrev = shootDown;

    const passDown = this.keys.has('KeyC') || this.keys.has('KeyE');
    const passJustPressed = passDown && !this.passDownPrev;
    const passJustReleased = !passDown && this.passDownPrev;
    if (passDown) this.passHoldTime += rawDt;
    const passHoldOut = this.passHoldTime;
    if (!passDown) this.passHoldTime = 0;
    this.passDownPrev = passDown;

    const trickPressed = this.justPressed.has('KeyZ') || this.justPressed.has('KeyQ');
    const gbPressed = this.justPressed.has('KeyF') || this.justPressed.has('KeyG') || this.justPressed.has('Enter');

    return {
      mx,
      mz,
      turbo,
      shootDown,
      shootJustPressed,
      shootJustReleased,
      shootHoldTime: holdTimeOut,
      passJustPressed,
      passJustReleased,
      passHoldTime: passHoldOut,
      trickPressed,
      gbPressed,
    };
  }

  private stepSimulation(dt: number, rawDt: number): void {
    const isAttract = this.phase === 'TITLE';
    const inp = this.pollInput(rawDt);

    this.shakeMag = Math.max(0, this.shakeMag - rawDt * 24);
    this.crowdHype = Math.max(0.22, this.crowdHype - rawDt * 0.14);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.pendingStyle = 0;
        this.comboMult = 1;
        this.comboLabel = '';
      }
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      this.callouts[i].timer -= rawDt;
      if (this.callouts[i].timer <= 0) this.callouts.splice(i, 1);
    }
    if (this.bigSlamTimer > 0) {
      this.bigSlamTimer -= rawDt;
      if (this.bigSlamTimer <= 0) this.bigSlam = null;
    }

    if (this.phase === 'SCORE_CELEBRATION') {
      this.celebTimer -= rawDt;
      this.updateBall(dt, isAttract);
      for (const p of this.players) {
        if (!p.active) continue;
        if (p.action === 'hang') {
          p.actionTimer -= dt;
          if (p.actionTimer <= 0) {
            p.action = 'celebrate';
            p.y = 0;
          }
        } else if (p.y > 0) {
          p.vy -= GRAVITY_V4 * dt;
          p.y = Math.max(0, p.y + p.vy * dt);
        }
      }
      if (this.celebTimer <= 0) {
        const w = checkWinner(this.scores, this.targetScore);
        if (w >= 0 && !isAttract) {
          this.winner = w as 0 | 1;
          this.phase = 'GAMEOVER';
          this.pushSnapshot(true);
        } else {
          this.phase = isAttract ? 'TITLE' : 'PLAYING';
          // Alternate possession after made bucket cleanly at top of arc!
          const nextTeam: 0 | 1 = this.possession === 0 ? 1 : 0;
          this.setupCheckBall(nextTeam);
        }
      }
      return;
    }

    // Step all active players
    for (const p of this.players) {
      if (!p.active) continue;
      if (p.trickCooldown > 0) p.trickCooldown -= dt;
      if (p.stealCooldown > 0) p.stealCooldown -= dt;
      if (p.actionTimer > 0) p.actionTimer = Math.max(0, p.actionTimer - dt);

      if (p.hasBall) {
        p.dribblePhase += dt * (Math.hypot(p.vx, p.vz) > 1.5 ? 10.5 : 7.8);
        if (this.needClear && this.isOutsideThreeArc(p.x, p.z)) {
          this.needClear = false;
          if (p.team === 0) this.addCallout('BALL CLEARED!', 'ATTACK THE RIM!', false);
        }
      }

      if (p.action === 'hang') {
        if (p.actionTimer <= 0) {
          p.action = 'idle';
          p.y = 0;
          p.z = Math.max(0.7, p.z);
        }
        continue;
      }

      if (p.action === 'dunk') {
        if (
          !isAttract &&
          p.isUser &&
          !p.dunkScored &&
          inp.trickPressed &&
          p.dunkKind !== 'betweenLegs' &&
          p.dunkKind !== 'spin360' &&
          p.dunkKind !== 'gamebreaker'
        ) {
          p.dunkKind = inp.turbo ? 'betweenLegs' : 'spin360';
          this.bankStyle(1500, p.dunkKind === 'betweenLegs' ? 'BETWEEN THE LEGS' : '360° AIR TRICK');
          this.addCallout(p.dunkKind === 'betweenLegs' ? 'BETWEEN THE LEGS!' : '360° JAM!', '+1,500 STYLE', true);
        }
        this.stepDunkFlight(p, isAttract);
        continue;
      }

      if (p.action === 'stumble') {
        p.stumbleTimer -= dt;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= 0.88;
        p.vz *= 0.88;
        if (p.stumbleTimer <= 0) p.action = 'idle';
        continue;
      }

      if (p.y > 0 || p.vy > 0) {
        p.y += p.vy * dt;
        p.vy -= GRAVITY_V4 * dt;
        if (p.y <= 0) {
          p.y = 0;
          p.vy = 0;
          if (p.action === 'block' || p.action === 'shoot') p.action = 'idle';
        }
      }

      if (!isAttract && p.isUser) {
        this.stepUser(p, inp, dt);
      } else {
        this.stepAI(p, dt, isAttract);
      }

      // Keep inside the 3-sided 3D streetball cage!
      p.x = Math.max(-COURT_HALF_W + 0.5, Math.min(COURT_HALF_W - 0.5, p.x));
      p.z = Math.max(COURT_BACK_Z + 0.65, Math.min(COURT_FRONT_Z - 0.5, p.z));
    }

    this.separatePlayers();
    this.checkBlocks();
    this.updateBall(dt, isAttract);
    this.updateUserFlags();

    if (!isAttract && this.ball.mode === 'ALLEY_OOP' && this.ball.oopWindowOpen && (inp.shootJustPressed || inp.shootDown)) {
      this.ball.oopPressed = true;
    }
  }

  private bankStyle(pts: number, label: string): void {
    this.pendingStyle += pts;
    this.comboMult = Math.min(5, this.comboMult + 1);
    this.comboLabel = label;
    this.comboTimer = 6.0;
  }

  private stepUser(p: PlayerV4, inp: ReturnType<EngineV4['pollInput']>, dt: number): void {
    if (this.possession !== 0 && inp.passJustPressed) {
      this.switchDefender();
      return;
    }
    if (inp.gbPressed && this.gbMeter[0] >= 100 && this.possession === 0 && this.gbActiveTeam !== 0) {
      this.activateGamebreaker(0);
      return;
    }

    // Hold-and-release jump shot meter
    if (p.hasBall && p.action === 'gather') {
      p.shotCharge = Math.min(1, p.shotCharge + dt * 1.35);
      if (inp.shootJustReleased || p.shotCharge >= 1) {
        if (inp.shootHoldTime < 0.14 && p.shotCharge < 0.24) {
          p.action = 'pumpFake';
          p.actionTimer = 0.32;
          p.actionDuration = 0.32;
          p.shotCharge = 0;
        } else {
          this.launchJumpShot(p);
        }
      }
      return;
    }

    // Movement (relative to behind-the-back 3D cage!)
    const speedBase = 4.6 + (p.def.speed - 70) * 0.055;
    const hotBonus = p.isOnFire || this.gbActiveTeam === 0 ? 1.18 : 1.0;
    const canSprint = inp.turbo && (p.turbo > 4 || p.isOnFire);
    p.isSprinting = canSprint && (Math.abs(inp.mx) > 0.1 || Math.abs(inp.mz) > 0.1);
    const spd = speedBase * (p.isSprinting ? 1.42 : 1.0) * hotBonus;

    const accel = Math.min(1, dt * 14);
    p.vx += (inp.mx * spd - p.vx) * accel;
    p.vz += (inp.mz * spd - p.vz) * accel;
    p.x += p.vx * dt;
    p.z += p.vz * dt;

    if (p.isOnFire) p.turbo = 100;
    else if (p.isSprinting) p.turbo = Math.max(0, p.turbo - dt * 24);
    else p.turbo = Math.min(100, p.turbo + dt * 16);

    const curSpd = Math.hypot(p.vx, p.vz);
    if (curSpd > 0.32) {
      p.facingYaw = Math.atan2(p.vx, p.vz);
      if (p.actionTimer <= 0 && p.y <= 0.02) p.action = 'run';
    } else if (p.actionTimer <= 0 && p.y <= 0.02) {
      p.action = 'idle';
      p.facingYaw = Math.atan2(RIM_X - p.x, RIM_Z - p.z);
    }

    if (p.hasBall) {
      if (inp.trickPressed && p.trickCooldown <= 0 && p.y <= 0.05) {
        this.performTrick(p, inp.turbo);
        return;
      }

      if (inp.passJustReleased) {
        const tgt = this.players.find((m) => m.active && m.isPassTarget);
        if (tgt) {
          const isOop = (inp.passHoldTime > 0.22 || inp.turbo) && Math.hypot(tgt.x, tgt.z) < 6.4 && !this.needClear;
          this.launchPass(p, tgt, isOop);
          this.userIdx = tgt.index;
          if (isOop) this.addCallout('ALLEY-OOP!', 'PRESS SHOOT TO SLAM!', true);
          return;
        }
      }

      if (inp.shootJustPressed && p.y <= 0.05) {
        if (this.needClear) {
          this.addCallout('CLEAR THE ARC!', 'TAKE IT PAST THE 3PT LINE', false);
          return;
        }
        const distRim = Math.hypot(p.x - RIM_X, p.z - RIM_Z);
        const dunkRange = p.isSprinting || p.isOnFire || this.gbActiveTeam === 0 ? 4.8 : 3.6;
        if (distRim <= dunkRange && p.z > -0.8) {
          this.startDunk(p, false);
        } else {
          p.action = 'gather';
          p.actionTimer = 1.0;
          p.actionDuration = 1.0;
          p.shotCharge = 0.08;
          p.shotSweetSpot = this.isOutsideThreeArc(p.x, p.z) ? 0.76 : 0.68;
        }
      }
      return;
    }

    // Defense actions
    if (inp.shootJustPressed && p.y <= 0.05) {
      this.startBlockJump(p);
    } else if (inp.trickPressed && p.stealCooldown <= 0) {
      this.performSteal(p, inp.turbo);
    }
  }

  private stepAI(p: PlayerV4, dt: number, isAttract: boolean): void {
    const carrier = this.ball.owner >= 0 ? this.players[this.ball.owner] : null;
    const isOffense = p.team === this.possession;
    const diffMul = this.difficulty === 'rookie' ? 0.84 : this.difficulty === 'legend' ? 1.12 : 0.98;
    const spdBase = (4.1 + (p.def.speed - 70) * 0.048) * diffMul;

    let tx = p.x;
    let tz = p.z;
    let sprint = false;

    if (this.ball.mode === 'LOOSE') {
      tx = this.ball.x;
      tz = this.ball.z;
      sprint = true;
    } else if (p.hasBall) {
      const distRim = Math.hypot(p.x, p.z);
      if (this.needClear) {
        // Dribble straight back past the 3pt arc!
        const ang = Math.atan2(p.x, Math.max(0.5, p.z));
        tx = Math.sin(ang) * (THREE_ARC_R + 0.9);
        tz = Math.cos(ang) * (THREE_ARC_R + 0.9);
        sprint = true;
      } else {
        // Drive aggressively toward the basket or shoot!
        const wobble = Math.sin(this.simTime * 1.9 + p.index) * 1.6;
        tx = wobble * 0.65;
        tz = 1.4;
        sprint = distRim < 6.2;

        if (p.trickCooldown <= 0 && distRim < 6.5 && distRim > 2.8 && Math.random() < dt * 0.65) {
          this.performTrick(p, true);
          return;
        }
        if (distRim < 3.4 && p.z > 0.6 && Math.random() < dt * 2.4) {
          this.startDunk(p, false);
          return;
        }
        if (distRim < 7.2 && Math.random() < dt * (isAttract ? 0.7 : 0.45)) {
          p.shotCharge = 0.66 + (Math.random() - 0.5) * 0.14;
          p.shotSweetSpot = this.isOutsideThreeArc(p.x, p.z) ? 0.76 : 0.68;
          this.launchJumpShot(p);
          return;
        }
        // Pass to open teammate occasionally
        if (this.squad > 1 && Math.random() < dt * 0.35) {
          const mates = this.players.filter((m) => m.active && m.team === p.team && m.index !== p.index);
          if (mates.length) {
            this.launchPass(p, mates[Math.floor(Math.random() * mates.length)], false);
            return;
          }
        }
      }
    } else if (isOffense) {
      // Off-ball wing spacing & periodic backdoor cuts toward the paint!
      const slot = p.index % 3;
      const side = slot === 1 ? -1 : slot === 2 ? 1 : 0;
      const cutting = Math.sin(this.simTime * 0.85 + p.index * 2.1) > 0.55;
      tx = cutting ? side * 1.4 : side * 4.4;
      tz = cutting ? 1.8 : 4.8 + (slot === 0 ? 2.2 : 0);
      sprint = cutting;
    } else {
      // Tight man-to-man half-court defense between mark and rim!
      const mark = this.players[p.defendIdx]?.active ? this.players[p.defendIdx] : carrier;
      if (mark) {
        const dx = mark.x - RIM_X;
        const dz = mark.z - RIM_Z;
        const d = Math.hypot(dx, dz) || 1;
        const shade = mark.hasBall ? 1.15 : 1.55;
        tx = mark.x - (dx / d) * shade;
        tz = Math.max(0.7, mark.z - (dz / d) * shade);
        sprint = Math.hypot(tx - p.x, tz - p.z) > 2.2;

        if (mark.hasBall && Math.hypot(mark.x - p.x, mark.z - p.z) < 1.35) {
          if ((mark.action === 'shoot' || mark.action === 'dunk') && p.y <= 0.05 && Math.random() < dt * 4.5) {
            this.startBlockJump(p);
          } else if (p.stealCooldown <= 0 && Math.random() < dt * 0.55 * diffMul) {
            this.performSteal(p, false);
          }
        }
      }
    }

    const dx = tx - p.x;
    const dz = tz - p.z;
    const dist = Math.hypot(dx, dz);
    const spd = spdBase * (sprint ? 1.32 : 1.0);
    const tvx = dist > 0.2 ? (dx / dist) * spd : 0;
    const tvz = dist > 0.2 ? (dz / dist) * spd : 0;
    const accel = Math.min(1, dt * 10);
    p.vx += (tvx - p.vx) * accel;
    p.vz += (tvz - p.vz) * accel;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.isSprinting = sprint && dist > 0.4;

    if (Math.hypot(p.vx, p.vz) > 0.3) {
      p.facingYaw = Math.atan2(p.vx, p.vz);
      if (p.actionTimer <= 0 && p.y <= 0.02) p.action = 'run';
    } else if (p.actionTimer <= 0 && p.y <= 0.02) {
      p.action = 'idle';
    }
  }

  private performTrick(p: PlayerV4, turbo: boolean): void {
    const pick = TRICK_POOL[Math.floor(Math.random() * (turbo ? TRICK_POOL.length : 3))];
    p.trickKind = pick.kind;
    p.action = 'trick';
    p.actionTimer = 0.42;
    p.actionDuration = 0.42;
    p.trickCooldown = 0.55;
    this.sound.playTrick(pick.kind === 'heezay');
    this.sound.playSqueak();
    this.stage.emitSparks(p.x, 0.06, p.z, 6, 0.9, 0.85, 0.72, 1.4);

    // Quick burst around defender
    p.x += (p.x >= 0 ? -0.35 : 0.35);
    p.z -= 0.45;

    // Check closest defender for ANKLE BREAKER!
    let victim: PlayerV4 | null = null;
    let bestD = 2.6;
    for (const opp of this.players) {
      if (!opp.active || opp.team === p.team || opp.action === 'stumble') continue;
      const d = Math.hypot(opp.x - p.x, opp.z - p.z);
      if (d < bestD) {
        bestD = d;
        victim = opp;
      }
    }

    if (victim) {
      const repeated = this.lastTrickKind === pick.kind;
      this.lastTrickKind = pick.kind;
      const award = computeTrickAward(pick.pts, this.comboMult, repeated);
      if (p.team === 0) this.bankStyle(award, pick.label);

      const breakChance = (pick.kind === 'heezay' ? 0.68 : 0.44) + (p.def.handles - 75) * 0.01;
      if (Math.random() < breakChance) {
        victim.action = 'stumble';
        victim.stumbleTimer = 1.15;
        victim.vx = (victim.x - p.x) * 2.2;
        victim.vz = 2.4;
        this.stats.ankles[p.team] += 1;
        this.sound.playAnkleBreaker();
        this.hitStop = 0.055;
        this.crowdHype = Math.max(this.crowdHype, 0.92);
        this.addCallout(
          pick.kind === 'heezay' ? 'OFF THE HEEZAY!' : 'ANKLE BREAKER!',
          p.team === 0 ? `+${award.toLocaleString()} STYLE` : victim.def.name,
          true,
          'ankles',
        );
      } else if (p.team === 0) {
        this.addCallout(pick.label, `+${award.toLocaleString()} STYLE`, false);
      }
    }
  }

  private launchPass(from: PlayerV4, to: PlayerV4, isOop: boolean): void {
    from.hasBall = false;
    from.action = 'pass';
    from.actionTimer = 0.28;
    from.actionDuration = 0.28;
    this.ball.mode = isOop ? 'ALLEY_OOP' : 'PASS';
    this.ball.owner = -1;
    this.ball.lastTouchTeam = from.team;
    this.ball.lastTouchIdx = from.index;
    this.ball.passTarget = to.index;
    this.ball.passFromX = from.x;
    this.ball.passFromY = 1.3;
    this.ball.passFromZ = from.z;
    this.ball.passTimer = 0;
    this.ball.passDuration = isOop ? 0.62 : Math.max(0.24, Math.hypot(to.x - from.x, to.z - from.z) * 0.065);
    this.ball.oopWindowOpen = false;
    this.ball.oopPressed = false;
    this.sound.playSqueak();
  }

  private startDunk(p: PlayerV4, fromOop: boolean): void {
    p.action = 'dunk';
    p.dunkStartX = p.x;
    p.dunkStartZ = p.z;
    p.dunkScored = false;
    const isGB = this.gbActiveTeam === p.team;
    p.dunkKind = isGB ? 'gamebreaker' : DUNK_POOL[Math.floor(Math.random() * DUNK_POOL.length)];
    p.actionDuration = isGB ? 0.72 : fromOop ? 0.56 : 0.64;
    p.actionTimer = p.actionDuration;
    p.dunkPeakY = isGB ? 2.85 : 2.35;

    this.ball.mode = 'DUNK';
    this.ball.owner = p.index;
    this.ball.lastTouchTeam = p.team;
    this.ball.lastTouchIdx = p.index;
    this.ball.isFire = p.isOnFire || isGB || fromOop;
    this.sound.playSqueak();
    this.stage.emitSparks(p.x, 0.05, p.z, 8, 0.9, 0.85, 0.75, 1.8);
  }

  private stepDunkFlight(p: PlayerV4, isAttract: boolean): void {
    const t = Math.min(1, 1 - p.actionTimer / Math.max(0.01, p.actionDuration));
    p.x = p.dunkStartX + (RIM_X - p.dunkStartX) * Math.min(1, t * 1.08);
    p.z = p.dunkStartZ + (0.48 - p.dunkStartZ) * Math.min(1, t * 1.08);
    p.y = Math.sin(t * Math.PI) * p.dunkPeakY;

    if (!p.dunkScored && t >= 0.78) {
      p.dunkScored = true;
      const isGB = this.gbActiveTeam === p.team;
      this.stage.triggerSlamEffects(isGB || p.isOnFire);
      this.sound.playDunkBoom(isGB || p.isOnFire);
      this.hitStop = isGB ? 0.11 : 0.085;
      this.shakeMag = isGB ? 16 : 11;
      this.crowdHype = 1.0;
      this.stats.dunks[p.team] += 1;

      const label =
        isGB
          ? 'GAMEBREAKER SLAM!'
          : p.dunkKind === 'windmill'
            ? 'WINDMILL JAM!'
            : p.dunkKind === 'spin360'
              ? '360° POSTER!'
              : p.dunkKind === 'betweenLegs'
                ? 'BETWEEN THE LEGS!'
                : 'POSTERIZED!';
      this.scoreBucket(p.team, p.index, 1, isGB, label, 'poster', isAttract);

      // Transition into dramatic rim hang!
      p.hasBall = false;
      p.action = 'hang';
      p.actionDuration = 0.44;
      p.actionTimer = 0.44;
      p.x = RIM_X;
      p.z = 0.34;

      this.ball.mode = 'LOOSE';
      this.ball.owner = -1;
      this.ball.x = RIM_X;
      this.ball.y = RIM_Y - 0.18;
      this.ball.z = RIM_Z;
      this.ball.vx = (Math.random() - 0.5) * 0.7;
      this.ball.vy = -4.2;
      this.ball.vz = 0.9;
      this.ball.looseCooldown = 0.6;
    }
  }

  private launchJumpShot(p: PlayerV4): void {
    const outside = this.isOutsideThreeArc(p.x, p.z);
    const val = outside ? 2 : 1;
    const err = Math.abs(p.shotCharge - p.shotSweetSpot);

    let closestDef = 9;
    for (const opp of this.players) {
      if (!opp.active || opp.team === p.team) continue;
      closestDef = Math.min(closestDef, Math.hypot(opp.x - p.x, opp.z - p.z));
    }

    const isGB = this.gbActiveTeam === p.team;
    const makeChance = computeShotMakeChance(err, closestDef, p.def.shot, outside, isGB || p.isOnFire);
    const willMake = Math.random() < makeChance;

    p.hasBall = false;
    p.action = 'shoot';
    p.actionDuration = 0.58;
    p.actionTimer = 0.58;
    p.vy = 4.6;
    p.shotCharge = 0;

    const flight = Math.max(0.68, Math.min(1.18, Math.hypot(p.x, p.z) * 0.13 + 0.38));
    this.ball.mode = 'SHOT';
    this.ball.owner = -1;
    this.ball.lastTouchTeam = p.team;
    this.ball.lastTouchIdx = p.index;
    this.ball.x = p.x;
    this.ball.y = 2.15;
    this.ball.z = p.z;
    this.ball.shotWillMake = willMake;
    this.ball.shotValue = val;
    this.ball.shotIsGB = isGB;
    this.ball.shotGrade = err < 0.065 ? 'perfect' : err < 0.14 ? 'good' : p.shotCharge < p.shotSweetSpot ? 'early' : 'late';
    this.ball.shotTime = 0;
    this.ball.shotFlight = flight;
    this.ball.shotRimChecked = false;
    this.ball.shotScored = false;
    this.ball.isFire = p.isOnFire || isGB;

    const missOffX = willMake ? 0 : (Math.random() > 0.5 ? 1 : -1) * 0.28;
    const missOffZ = willMake ? 0 : 0.22;
    this.ball.vx = (RIM_X + missOffX - this.ball.x) / flight;
    this.ball.vz = (RIM_Z + missOffZ - this.ball.z) / flight;
    this.ball.vy = (RIM_Y + 0.06 - this.ball.y + 0.5 * GRAVITY_V4 * flight * flight) / flight;

    if (p.isUser && this.ball.shotGrade === 'perfect') {
      this.addCallout('PERFECT RELEASE!', outside ? 'FROM DOWNTOWN!' : 'WET!', true);
    }
  }

  private startBlockJump(p: PlayerV4): void {
    p.action = 'block';
    p.actionDuration = 0.52;
    p.actionTimer = 0.52;
    p.vy = 5.4;
    this.sound.playSqueak();
  }

  private performSteal(p: PlayerV4, shove: boolean): void {
    p.action = shove ? 'shove' : 'steal';
    p.actionDuration = 0.34;
    p.actionTimer = 0.34;
    p.stealCooldown = 0.72;

    const carrier = this.ball.owner >= 0 ? this.players[this.ball.owner] : null;
    if (!carrier || carrier.team === p.team || carrier.action === 'dunk') return;
    const d = Math.hypot(carrier.x - p.x, carrier.z - p.z);
    if (d > (shove ? 1.85 : 1.55)) return;

    const chance = shove ? 0.55 : 0.34;
    if (Math.random() < chance) {
      carrier.hasBall = false;
      carrier.action = 'stumble';
      carrier.stumbleTimer = shove ? 1.05 : 0.65;
      carrier.vx = (carrier.x - p.x) * 2.5;
      carrier.vz = (carrier.z - p.z) * 2.5;

      this.possession = p.team;
      this.needClear = !this.isOutsideThreeArc(p.x, p.z);
      p.hasBall = true;
      this.ball.mode = 'HELD';
      this.ball.owner = p.index;
      this.ball.lastTouchTeam = p.team;
      this.ball.lastTouchIdx = p.index;
      this.stats.steals[p.team] += 1;
      if (p.team === 0) this.userIdx = p.index;
      if (shove) this.sound.playShove();
      else this.sound.playSqueak();
      this.addCallout(shove ? 'HARD SHOVE!' : 'PICKED POCKET!', this.needClear ? 'TAKE IT PAST THE ARC!' : 'TURNOVER!', p.team === 0);
    }
  }

  private switchDefender(): void {
    const mates = this.players.filter((p) => p.active && p.team === 0 && p.index !== this.userIdx);
    if (!mates.length) return;
    mates.sort((a, b) => Math.hypot(a.x - this.ball.x, a.z - this.ball.z) - Math.hypot(b.x - this.ball.x, b.z - this.ball.z));
    this.userIdx = mates[0].index;
    this.updateUserFlags();
  }

  private activateGamebreaker(team: 0 | 1): void {
    this.gbMeter[team] = 0;
    this.gbActiveTeam = team;
    this.crowdHype = 1.0;
    this.sound.playGamebreaker();
    this.addCallout('GAMEBREAKER!', 'UNSTOPPABLE BOOST!', true, 'gamebreaker');
  }

  private checkBlocks(): void {
    if (this.ball.mode !== 'SHOT' || this.ball.shotTime > 0.35) return;
    for (const p of this.players) {
      if (!p.active || p.team === this.ball.lastTouchTeam || p.action !== 'block') continue;
      const d = Math.hypot(p.x - this.ball.x, p.z - this.ball.z);
      if (d < 1.15 && Math.abs(p.y + 1.85 - this.ball.y) < 1.0) {
        this.ball.mode = 'LOOSE';
        this.ball.vx = (p.x - this.ball.x) * -3.5 + (Math.random() - 0.5) * 2;
        this.ball.vy = 2.6;
        this.ball.vz = 4.2;
        this.ball.looseCooldown = 0.25;
        this.stats.blocks[p.team] += 1;
        this.hitStop = 0.065;
        this.crowdHype = 0.95;
        this.sound.playBlock();
        this.stage.emitSparks(this.ball.x, this.ball.y, this.ball.z, 18, 0.4, 0.85, 1.0, 3.2);
        this.addCallout('REJECTED!', `${p.def.name} SAYS NO!`, p.team === 0, 'block');
        return;
      }
    }
  }

  private separatePlayers(): void {
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i];
      if (!a.active || a.action === 'dunk' || a.action === 'hang') continue;
      for (let j = i + 1; j < this.players.length; j++) {
        const b = this.players[j];
        if (!b.active || b.action === 'dunk' || b.action === 'hang') continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const minD = 0.82;
        if (d < minD && d > 0.001) {
          const push = (minD - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
        }
      }
    }
  }

  private updateBall(dt: number, isAttract: boolean): void {
    const b = this.ball;
    if (b.looseCooldown > 0) b.looseCooldown -= dt;

    if (b.mode === 'HELD' || b.mode === 'DUNK') {
      const own = this.players[b.owner];
      if (own) {
        b.x = own.x;
        b.y = own.y + 1.1;
        b.z = own.z;
      }
      return;
    }

    if (b.mode === 'PASS' || b.mode === 'ALLEY_OOP') {
      b.passTimer += dt;
      const u = Math.min(1, b.passTimer / Math.max(0.05, b.passDuration));
      const tgt = this.players[b.passTarget];
      if (!tgt) {
        b.mode = 'LOOSE';
        return;
      }
      const arcH = b.mode === 'ALLEY_OOP' ? 2.6 : 0.7;
      b.x = b.passFromX + (tgt.x - b.passFromX) * u;
      b.z = b.passFromZ + (tgt.z - b.passFromZ) * u;
      b.y = b.passFromY + (1.35 - b.passFromY) * u + Math.sin(u * Math.PI) * arcH;

      if (b.mode === 'ALLEY_OOP' && u > 0.58) b.oopWindowOpen = true;
      if (u >= 1) {
        if (b.mode === 'ALLEY_OOP' && (b.oopPressed || !tgt.isUser)) {
          tgt.hasBall = true;
          this.startDunk(tgt, true);
          this.addCallout('ALLEY-OOP JAM!', `${tgt.def.name} FINISHES!`, true, 'oop');
        } else {
          tgt.hasBall = true;
          b.mode = 'HELD';
          b.owner = tgt.index;
          b.lastTouchTeam = tgt.team;
          b.lastTouchIdx = tgt.index;
        }
      }
      return;
    }

    if (b.mode === 'SHOT') {
      b.shotTime += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.vy -= GRAVITY_V4 * dt;

      if (!b.shotRimChecked && b.shotTime >= b.shotFlight) {
        b.shotRimChecked = true;
        if (b.shotWillMake) {
          b.shotScored = true;
          this.stage.triggerSwishEffects(b.vx, b.vz);
          this.sound.playSwish(true);
          if (b.shotValue === 2) this.stats.threes[b.lastTouchTeam] += 1;
          this.scoreBucket(
            b.lastTouchTeam,
            b.lastTouchIdx,
            b.shotValue,
            b.shotIsGB,
            b.shotValue === 2 ? 'FROM DOWNTOWN!' : 'NOTHING BUT CHAIN!',
            undefined,
            isAttract,
          );
          b.mode = 'LOOSE';
          b.vx *= 0.2;
          b.vz *= 0.2;
          b.vy = -3.2;
          b.looseCooldown = 0.55;
        } else {
          this.sound.playRimClang();
          this.stage.triggerSlamEffects(false);
          b.mode = 'LOOSE';
          b.vx = (Math.random() - 0.5) * 4.2;
          b.vy = 3.6 + Math.random() * 1.4;
          b.vz = 2.4 + Math.random() * 2.2;
          b.looseCooldown = 0.22;
        }
      }
      return;
    }

    // LOOSE ball physics + rebound pickup
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    b.vy -= GRAVITY_V4 * dt;
    if (b.y < BALL_R) {
      b.y = BALL_R;
      b.vy = Math.abs(b.vy) * 0.62;
      b.vx *= 0.84;
      b.vz *= 0.84;
      if (b.vy > 1.2) this.sound.playDribble();
    }
    b.x = Math.max(-COURT_HALF_W + 0.3, Math.min(COURT_HALF_W - 0.3, b.x));
    b.z = Math.max(COURT_BACK_Z + 0.4, Math.min(COURT_FRONT_Z - 0.3, b.z));

    if (b.looseCooldown <= 0 && this.phase !== 'SCORE_CELEBRATION') {
      for (const p of this.players) {
        if (!p.active || p.action === 'stumble') continue;
        const d = Math.hypot(p.x - b.x, p.z - b.z);
        if (d < 0.95 && b.y < p.y + 2.1) {
          const changedTeam = p.team !== this.possession;
          this.possession = p.team;
          if (changedTeam) {
            this.needClear = !this.isOutsideThreeArc(p.x, p.z);
            if (p.team === 0 && this.needClear) {
              this.addCallout('REBOUND!', 'CLEAR IT PAST THE ARC!', false);
            }
          }
          p.hasBall = true;
          b.mode = 'HELD';
          b.owner = p.index;
          b.lastTouchTeam = p.team;
          b.lastTouchIdx = p.index;
          if (p.team === 0) this.userIdx = p.index;
          this.sound.playDribble();
          break;
        }
      }
    }
  }

  private scoreBucket(
    team: 0 | 1,
    scorerIdx: number,
    value: number,
    isGB: boolean,
    label: string,
    bigKey: 'poster' | undefined,
    isAttract: boolean,
  ): void {
    const delta = computeScoreDelta(value, isGB, isGB ? 1 : 0);
    if (!isAttract) {
      this.scores = applyScoreChange(this.scores, team, delta);
      if (team === 0) {
        this.gbMeter[0] = addGamebreakerFill(this.gbMeter[0], this.pendingStyle, delta.add);
      } else {
        this.gbMeter[1] = addGamebreakerFill(this.gbMeter[1], 1400, delta.add);
      }
    }
    this.pendingStyle = 0;
    this.comboMult = 1;
    this.comboLabel = '';
    if (isGB) this.gbActiveTeam = -1;

    // Track ON FIRE streak (3 straight buckets!)
    for (const p of this.players) {
      if (p.index === scorerIdx) {
        p.streak += 1;
        p.isOnFire = p.streak >= 3;
        if (p.isOnFire && !isAttract) this.addCallout(`${p.def.name} IS ON FIRE!`, 'UNLIMITED TURBO!', true);
      } else if (p.team !== team) {
        p.streak = 0;
        p.isOnFire = false;
      }
    }

    this.crowdHype = 1.0;
    this.addCallout(
      label,
      isGB ? `+${delta.add} · THEY LOSE ${delta.subtract}` : `+${delta.add} PT${delta.add > 1 ? 'S' : ''}`,
      team === 0 || isGB,
      bigKey,
    );
    this.phase = 'SCORE_CELEBRATION';
    this.celebTimer = isAttract ? 1.15 : 1.45;
    this.pushSnapshot(true);
  }

  private renderScene(dt: number): void {
    const carrier = this.ball.owner >= 0 ? this.players[this.ball.owner] : null;
    const heads = this.stage.renderFrame({
      venue: this.venue,
      phase: this.phase,
      players: this.players,
      ball: this.ball,
      possession: this.possession,
      needClear: this.needClear,
      gbActiveTeam: this.gbActiveTeam,
      bigHead: this.bigHead,
      crowdHype: this.crowdHype,
      shakeMag: this.shakeMag,
      simTime: this.simTime,
      dt,
      isTightDefense: (p) =>
        !p.hasBall &&
        p.team !== this.possession &&
        !!carrier &&
        Math.hypot(carrier.x - p.x, carrier.z - p.z) < 3.6,
    });
    this.headPositions.clear();
    for (const [id, vec] of heads) this.headPositions.set(id, { x: vec.x, y: vec.y, z: vec.z });
  }

  private pushSnapshot(force: boolean): void {
    void force;
    const user = this.players[this.userIdx] || this.players[0];
    const tags: FloatingTagV4[] = [];
    if (this.phase === 'PLAYING') {
      for (const p of this.players) {
        if (!p.active) continue;
        if (p.team === 0 && (!p.isUser || p.isPassTarget)) {
          const hp = this.headPositions.get(p.def.id);
          const proj = this.stage.project(hp ? hp.x : p.x, (hp ? hp.y : p.y + 1.8) + 0.34, hp ? hp.z : p.z);
          tags.push({
            name: p.def.name,
            sub: p.isPassTarget ? 'HOLD C/E FOR LOB' : '',
            x: proj.x,
            y: proj.y,
            visible: proj.visible,
            isTarget: p.isPassTarget,
          });
        }
      }
    }

    let smX = 0;
    let smY = 0;
    const showMeter = this.phase === 'PLAYING' && user.hasBall && user.action === 'gather';
    if (showMeter) {
      const proj = this.stage.project(user.x + 0.55, user.y + 1.75, user.z);
      smX = proj.x;
      smY = proj.y;
    }

    this.onSnapshot({
      phase: this.phase,
      venue: this.venue,
      squad: this.squad,
      difficulty: this.difficulty,
      targetScore: this.targetScore,
      bigHead: this.bigHead,
      muted: this.sound.isMuted,
      scores: [this.scores[0], this.scores[1]],
      possession: this.possession,
      needClear: this.needClear,
      gbMeter: [this.gbMeter[0], this.gbMeter[1]],
      gbActiveTeam: this.gbActiveTeam,
      pendingStyle: this.pendingStyle,
      comboMult: this.comboMult,
      comboLabel: this.comboLabel,
      userTurbo: user.turbo,
      userName: user.def.name,
      userOnFire: user.isOnFire,
      shotMeter: {
        visible: showMeter,
        charge: user.shotCharge,
        sweet: user.shotSweetSpot,
        x: smX,
        y: smY,
      },
      tags,
      callouts: this.callouts.map((c) => ({ ...c })),
      bigSlam: this.bigSlam ? { ...this.bigSlam } : null,
      winner: this.winner,
      stats: {
        dunks: [this.stats.dunks[0], this.stats.dunks[1]],
        ankles: [this.stats.ankles[0], this.stats.ankles[1]],
        blocks: [this.stats.blocks[0], this.stats.blocks[1]],
        steals: [this.stats.steals[0], this.stats.steals[1]],
        threes: [this.stats.threes[0], this.stats.threes[1]],
      },
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);
    this.stage.dispose();
  }
}
