export const COURT_LENGTH = 24.0;
export const COURT_WIDTH = 14.0;
export const HALF_LENGTH = COURT_LENGTH / 2; // 12
export const HALF_WIDTH = COURT_WIDTH / 2; // 7

export const HOOP_X = 10.35;
export const RIM_Y = 3.05;
export const RIM_RADIUS = 0.28;
export const BACKBOARD_X = 10.85;
export const THREE_PT_RADIUS = 5.4;
export const KEY_WIDTH = 4.2;
export const KEY_LENGTH = 4.6;
export const BALL_RADIUS = 0.145;

export const GRAVITY = 21.5;

export type CourtId = 'arena' | 'rucker' | 'venice' | 'rooftop';
export type Difficulty = 'rookie' | 'street' | 'legend';
export type GameMode = 'pickup11' | 'street21';
export type SquadSize = 1 | 2 | 3;
export type ControlPreset = 'arcade' | 'wasdMouse' | 'compactWasd';
export type HairStyle = 'afro' | 'cornrows' | 'headband' | 'fade' | 'buzz';

export type TrickType =
  | 'crossover'
  | 'behindBack'
  | 'spin'
  | 'shamgod'
  | 'slipSlide'
  | 'heezay';

export type DunkStyle =
  | 'tomahawk'
  | 'spin360'
  | 'windmill'
  | 'betweenLegs'
  | 'selfOop'
  | 'frontFlip'
  | 'backboardShatter'
  | 'gamebreaker';

export type PlayerAction =
  | 'idle'
  | 'run'
  | 'trick'
  | 'pumpFake'
  | 'gather'
  | 'shoot'
  | 'dunk'
  | 'pass'
  | 'block'
  | 'steal'
  | 'shove'
  | 'stumble'
  | 'celebrate'
  | 'oopCatch'
  | 'inbound'
  | 'gbPose';

export type BallMode = 'HELD' | 'PASS' | 'ALLEY_OOP' | 'SHOT' | 'DUNK' | 'LOOSE';

export type GamePhase =
  | 'TITLE'
  | 'PLAYING'
  | 'GAMEBREAKER_L2'
  | 'SCORE_CELEBRATION'
  | 'INBOUND'
  | 'PAUSED'
  | 'GAMEOVER';

export interface PlayerRatings {
  speed: number;
  handles: number;
  dunk: number;
  shot: number;
  block: number;
  power: number;
}

export interface PlayerProfile {
  id: string;
  name: string;
  number: string;
  team: 0 | 1;
  role: string;
  height: number; // meters, 1.85..2.13
  build: number; // width scale 0.92..1.20
  skin: string;
  hairColor: string;
  hairStyle: HairStyle;
  hasHeadband: boolean;
  headbandColor: string;
  hasSleeve: boolean;
  sleeveArm: 'left' | 'right' | 'both';
  hasWristbands: boolean;
  shoePrimary: string;
  shoeAccent: string;
  jerseyPrimary: string;
  jerseyAccent: string;
  jerseyText: string;
  shortsColor: string;
  teamName: string;
  ratings: PlayerRatings;
}

export interface PlayerState {
  profile: PlayerProfile;
  index: number;
  team: 0 | 1;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: number; // +1 right, -1 left
  turbo: number; // 0..100
  isSprinting: boolean;
  hasBall: boolean;
  action: PlayerAction;
  actionTimer: number;
  actionDuration: number;
  trickType: TrickType;
  trickCooldown: number;
  dunkStyle: DunkStyle;
  dunkStartX: number;
  dunkStartZ: number;
  dunkTargetHoopX: number;
  dunkPeakY: number;
  dunkScored: boolean;
  stumbleTimer: number;
  stealCooldown: number;
  shotCharge: number; // 0..1
  shotSweetSpot: number; // 0..1
  shotReleased: boolean;
  dribblePhase: number;
  stridePhase: number;
  defendTargetIndex: number;
  cutTimer: number;
  cutCooldown: number;
  pumpFakeWindow: number;
  isUserControlled: boolean;
  isPassTarget: boolean;
  inGamebreakerAura: boolean;
  highlightTimer: number;
  streakCount: number;
  isHeatingUp: boolean;
  isOnFire: boolean;
  active: boolean;
}

export interface BallState {
  mode: BallMode;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  carrierIndex: number;
  lastTouchTeam: 0 | 1;
  lastTouchIndex: number;
  passTargetIndex: number;
  passFromX: number;
  passFromY: number;
  passFromZ: number;
  passTimer: number;
  passDuration: number;
  targetHoopX: number;
  shotWillMake: boolean;
  shotValue: number;
  shotIsGamebreaker: boolean;
  shotQuality: number;
  shotTime: number;
  shotFlightDuration: number;
  shotRimChecked: boolean;
  shotBackboardHit: boolean;
  shotScored: boolean;
  oopCatchWindowOpen: boolean;
  oopPressedInWindow: boolean;
  isFire: boolean;
  loosePickupCooldown: number;
}

export interface HoopVisualState {
  rimFlex: number;
  rimVel: number;
  netWave: number;
  netDir: number;
  backboardShake: number;
  fireTimer: number;
}

export interface CourtTheme {
  id: CourtId;
  name: string;
  city: string;
  subtitle: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sunColor: string;
  sunRingColor: string;
  courtBase: string;
  courtShade: string;
  apronColor: string;
  keyColor: string;
  keyAccent: string;
  lineColor: string;
  centerColor: string;
  centerLabel: string;
  inkColor: string;
  rimColor: string;
  stanchionColor: string;
  padColor: string;
  crowdColors: [string, string, string];
  hasRain: boolean;
  hasPuddles: boolean;
  hasPalms: boolean;
  hasOcean: boolean;
  hasBrownstones: boolean;
  hasSkyscrapers: boolean;
  netType: 'chain' | 'nylon';
}

export interface MatchStats {
  dunks: [number, number];
  ankleBreakers: [number, number];
  blocks: [number, number];
  steals: [number, number];
  twos: [number, number];
  gamebreakers: [number, number];
  maxTrickChain: number;
  totalTrickPoints: number;
}

export interface CalloutEvent {
  id: number;
  title: string;
  subtitle: string;
  tone: 'gold' | 'crimson' | 'ice' | 'chalk';
  timer: number;
  duration: number;
  worldX?: number;
  worldY?: number;
  worldZ?: number;
}

export interface ShotMeterHUD {
  visible: boolean;
  screenX: number;
  screenY: number;
  value: number;
  sweetCenter: number;
  sweetWidth: number;
  feedback: '' | 'SPLASH!' | 'GOOD' | 'EARLY' | 'LATE';
  feedbackTimer: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  courtId: CourtId;
  difficulty: Difficulty;
  gameMode: GameMode;
  squadSize: SquadSize;
  bigHeadMode: boolean;
  controlPreset: ControlPreset;
  targetScore: number;
  audioMuted: boolean;
  showControls: boolean;
  scores: [number, number];
  possession: 0 | 1;
  gbMeter: [number, number];
  gbActiveTeam: -1 | 0 | 1;
  gbActiveLevel: 0 | 1 | 2;
  gbTimer: number;
  firePlayerName: string;
  fireTeam: -1 | 0 | 1;
  pendingTrickPoints: number;
  trickMultiplier: number;
  trickComboLabel: string;
  trickBankTimer: number;
  controlledPlayer: {
    name: string;
    number: string;
    role: string;
    turbo: number;
    hasBall: boolean;
    onOffense: boolean;
    inOopWindow: boolean;
    streakCount: number;
    isHeatingUp: boolean;
    isOnFire: boolean;
  };
  callout: CalloutEvent | null;
  shotMeter: ShotMeterHUD;
  stats: MatchStats;
  winner: -1 | 0 | 1;
  l2BannerText: string;
}
