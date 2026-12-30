import './styles/main.css';
import { EngineV4 } from './game/v4/EngineV4';
import { HudV4 } from './game/v4/HudV4';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud-root') as HTMLElement | null;

if (!canvas || !hudRoot) {
  throw new Error('Street Legends mount elements missing');
}

let engine!: EngineV4;

const hud = new HudV4(hudRoot, {
  onSelectVenue: (v) => engine.setVenue(v),
  onSelectSquad: (s) => engine.setSquad(s),
  onSelectDifficulty: (d) => engine.setDifficulty(d),
  onSelectTarget: (t) => engine.setTargetScore(t),
  onToggleBigHead: () => engine.toggleBigHead(),
  onStartMatch: () => engine.startMatch(),
  onTogglePause: () => engine.togglePause(),
  onToggleMute: () => engine.toggleMute(),
  onReturnTitle: () => engine.returnToTitle(),
});

engine = new EngineV4(canvas, (snap) => hud.render(snap));

window.addEventListener('beforeunload', () => engine.dispose());
