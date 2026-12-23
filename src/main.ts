import './styles/main.css';
import { GameEngine } from './game/engine/GameEngine';
import { StreetHUD } from './game/ui/HUD';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud-root') as HTMLElement | null;

if (!canvas || !hudRoot) {
  throw new Error('Street Legends mount elements missing');
}

let engine!: GameEngine;

const hud = new StreetHUD(hudRoot, {
  onSelectCourt: (id) => engine.setCourt(id),
  onSelectDifficulty: (d) => engine.setDifficulty(d),
  onSelectMode: (m) => engine.setGameMode(m),
  onSelectSquadSize: (s) => engine.setSquadSize(s),
  onToggleBigHead: () => engine.toggleBigHeadMode(),
  onSelectControlPreset: (p) => engine.setControlPreset(p),
  onCycleControlPreset: () => engine.cycleControlPreset(),
  onStartMatch: () => engine.startMatch(),
  onTogglePause: () => engine.togglePause(),
  onToggleMute: () => engine.toggleMute(),
  onToggleControls: () => engine.toggleControls(),
  onReturnTitle: () => engine.returnToTitle(),
});

engine = new GameEngine(canvas, (snap) => hud.render(snap));

window.addEventListener('beforeunload', () => engine.dispose());
