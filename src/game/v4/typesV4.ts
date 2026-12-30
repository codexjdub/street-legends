export type VenueId = 'rucker' | 'venice' | 'rooftop';
export type SquadMode = 1 | 2 | 3;
export type DifficultyV4 = 'rookie' | 'street' | 'legend';
export type TargetScore = 11 | 21;
export type PhaseV4 = 'TITLE' | 'PLAYING' | 'SCORE_CELEBRATION' | 'PAUSED' | 'GAMEOVER';

export const COURT_HALF_W = 6.8;
export const COURT_BACK_Z = -1.6;
export const COURT_FRONT_Z = 11.4;
export const RIM_X = 0;
export const RIM_Y = 3.05;
export const RIM_Z = 0;
export const BACKBOARD_Z = -0.46;
export const THREE_ARC_R = 6.15;
export const KEY_HALF_W = 2.15;
export const KEY_FRONT_Z = 3.6;
export const BALL_R = 0.14;
export const GRAVITY_V4 = 20.5;

export type TrickKind = 'crossover' | 'behindBack' | 'spin' | 'heezay';
export type DunkKind = 'tomahawk' | 'windmill' | 'spin360' | 'betweenLegs' | 'twoHand' | 'gamebreaker';

export type ActionV4 =
  | 'idle'
  | 'run'
  | 'trick'
  | 'pumpFake'
  | 'gather'
  | 'shoot'
  | 'dunk'
  | 'hang'
  | 'pass'
  | 'block'
  | 'steal'
  | 'shove'
  | 'stumble'
  | 'celebrate';

export interface RosterDefV4 {
  id: 'silk' | 'stretch' | 'brickhouse' | 'bonafide' | 'treysmooth' | 'djtitan';
  name: string;
  number: string;
  team: 0 | 1;
  role: string;
  speed: number;
  handles: number;
  dunk: number;
  shot: number;
  block: number;
}

export const ROSTER_V4: RosterDefV4[] = [
  { id: 'silk', name: 'SILK', number: '1', team: 0, role: 'ANKLE BREAKER', speed: 94, handles: 97, dunk: 86, shot: 88, block: 72 },
  { id: 'stretch', name: 'STRETCH', number: '7', team: 0, role: 'RIM REAPER', speed: 88, handles: 85, dunk: 97, shot: 84, block: 90 },
  { id: 'brickhouse', name: 'BRICK', number: '34', team: 0, role: 'ENFORCER', speed: 78, handles: 74, dunk: 95, shot: 76, block: 95 },
  { id: 'bonafide', name: 'BONAFIDE', number: '3', team: 1, role: 'CROSSOVER KING', speed: 93, handles: 95, dunk: 84, shot: 89, block: 74 },
  { id: 'treysmooth', name: 'TREY', number: '11', team: 1, role: 'DEADEYE', speed: 86, handles: 86, dunk: 82, shot: 96, block: 78 },
  { id: 'djtitan', name: 'TITAN', number: '44', team: 1, role: 'PAINT BOSS', speed: 76, handles: 70, dunk: 96, shot: 74, block: 96 },
];

export interface PlayerV4 {
  def: RosterDefV4;
  index: number;
  team: 0 | 1;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingYaw: number; // radians, Math.atan2(dx, dz)
  turbo: number;
  isSprinting: boolean;
  hasBall: boolean;
  action: ActionV4;
  actionTimer: number;
  actionDuration: number;
  trickKind: TrickKind;
  trickCooldown: number;
  dunkKind: DunkKind;
  dunkStartX: number;
  dunkStartZ: number;
  dunkPeakY: number;
  dunkScored: boolean;
  stumbleTimer: number;
  stealCooldown: number;
  shotCharge: number;
  shotSweetSpot: number;
  dribblePhase: number;
  defendIdx: number;
  isUser: boolean;
  isPassTarget: boolean;
  isOnFire: boolean;
  streak: number;
}

export type BallModeV4 = 'HELD' | 'PASS' | 'ALLEY_OOP' | 'SHOT' | 'DUNK' | 'LOOSE';

export interface BallV4 {
  mode: BallModeV4;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  owner: number;
  lastTouchTeam: 0 | 1;
  lastTouchIdx: number;
  passTarget: number;
  passFromX: number;
  passFromY: number;
  passFromZ: number;
  passTimer: number;
  passDuration: number;
  shotWillMake: boolean;
  shotValue: number;
  shotIsGB: boolean;
  shotGrade: 'perfect' | 'good' | 'early' | 'late';
  shotTime: number;
  shotFlight: number;
  shotRimChecked: boolean;
  shotScored: boolean;
  oopWindowOpen: boolean;
  oopPressed: boolean;
  isFire: boolean;
  looseCooldown: number;
}

export interface HudCalloutV4 {
  id: number;
  title: string;
  subtitle: string;
  hot: boolean;
  bigKey?: 'ankles' | 'poster' | 'block' | 'gamebreaker' | 'oop';
  timer: number;
}

export interface FloatingTagV4 {
  name: string;
  sub: string;
  x: number;
  y: number;
  visible: boolean;
  isTarget: boolean;
}

export interface SnapshotV4 {
  phase: PhaseV4;
  venue: VenueId;
  squad: SquadMode;
  difficulty: DifficultyV4;
  targetScore: TargetScore;
  bigHead: boolean;
  muted: boolean;
  scores: [number, number];
  possession: 0 | 1;
  needClear: boolean;
  gbMeter: [number, number];
  gbActiveTeam: -1 | 0 | 1;
  pendingStyle: number;
  comboMult: number;
  comboLabel: string;
  userTurbo: number;
  userName: string;
  userOnFire: boolean;
  shotMeter: {
    visible: boolean;
    charge: number;
    sweet: number;
    x: number;
    y: number;
  };
  tags: FloatingTagV4[];
  callouts: HudCalloutV4[];
  bigSlam: { key: 'ankles' | 'poster' | 'block' | 'gamebreaker' | 'oop'; id: number } | null;
  winner: -1 | 0 | 1;
  stats: {
    dunks: [number, number];
    ankles: [number, number];
    blocks: [number, number];
    steals: [number, number];
    threes: [number, number];
  };
}
