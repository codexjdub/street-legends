import { ControlPreset } from '../types';

export interface FrameInput {
  moveX: number;
  moveZ: number;
  turbo: boolean;
  trickPressed: boolean;
  shootDown: boolean;
  shootJustPressed: boolean;
  shootJustReleased: boolean;
  shootHoldTime: number;
  passPressed: boolean;
  gamebreakerPressed: boolean;
  mutePressed: boolean;
  controlsPressed: boolean;
  pausePressed: boolean;
}

export interface ControlLegend {
  preset: ControlPreset;
  shortName: string;
  shootKey: string;
  passKey: string;
  trickKey: string;
  turboKey: string;
  gbKey: string;
  moveKey: string;
  items: Array<{ k: string; label: string }>;
  hintText: string;
}

export const CONTROL_PRESET_ORDER: ControlPreset[] = ['arcade', 'wasdMouse', 'compactWasd'];

export const CONTROL_LEGENDS: Record<ControlPreset, ControlLegend> = {
  arcade: {
    preset: 'arcade',
    shortName: 'ARROWS + ZXC',
    moveKey: 'Arrows',
    turboKey: 'Shift/A',
    passKey: 'Z',
    shootKey: 'X',
    trickKey: 'C',
    gbKey: 'S',
    items: [
      { k: 'Arrows', label: 'Move' },
      { k: 'Shift/A', label: 'Turbo' },
      { k: 'Z', label: 'Pass/Oop' },
      { k: 'X', label: 'Shoot/Dunk' },
      { k: 'C', label: 'Trick/Steal' },
      { k: 'S', label: 'Gamebreaker' },
    ],
    hintText: 'Arrows Move · Shift/A Turbo · Z Pass/Oop · X Shoot/Dunk · C Trick/Steal · S Gamebreaker',
  },
  wasdMouse: {
    preset: 'wasdMouse',
    shortName: 'WASD + MOUSE',
    moveKey: 'WASD',
    turboKey: 'Shift',
    passKey: 'R-Click',
    shootKey: 'L-Click',
    trickKey: 'Q/E',
    gbKey: 'F',
    items: [
      { k: 'WASD', label: 'Move' },
      { k: 'Shift', label: 'Turbo' },
      { k: 'L-Click', label: 'Shoot/Dunk' },
      { k: 'R-Click', label: 'Pass/Oop' },
      { k: 'Q/E', label: 'Trick/Steal' },
      { k: 'F', label: 'Gamebreaker' },
    ],
    hintText: 'WASD Move · Shift Turbo · L-Click/Space Shoot/Dunk · R-Click Pass/Oop · Q/E Trick · F GB',
  },
  compactWasd: {
    preset: 'compactWasd',
    shortName: 'WASD + QEF',
    moveKey: 'WASD',
    turboKey: 'Shift',
    passKey: 'E',
    shootKey: 'Space',
    trickKey: 'Q',
    gbKey: 'F',
    items: [
      { k: 'WASD', label: 'Move' },
      { k: 'Shift', label: 'Turbo' },
      { k: 'Space', label: 'Shoot/Dunk' },
      { k: 'E', label: 'Pass/Oop' },
      { k: 'Q', label: 'Trick/Steal' },
      { k: 'F', label: 'Gamebreaker' },
    ],
    hintText: 'WASD Move · Shift Turbo · Space Shoot/Dunk · E Pass/Oop · Q Trick/Steal · F Gamebreaker',
  },
};

const STORAGE_KEY = 'street-legends-control-preset';

export function loadSavedControlPreset(): ControlPreset {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === 'arcade' || val === 'wasdMouse' || val === 'compactWasd') return val;
  } catch {
    // ignore storage errors
  }
  return 'arcade';
}

export class InputManager {
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private justReleased = new Set<string>();
  private mouseLeftDown = false;
  private mouseLeftJustPressed = false;
  private mouseLeftJustReleased = false;
  private mouseRightJustPressed = false;
  private shootHold = 0;
  private prevGpButtons: boolean[] = [];
  private preset: ControlPreset;
  private canvas: HTMLCanvasElement;

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (!this.keys.has(code)) {
      this.justPressed.add(code);
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const code = e.code;
    this.keys.delete(code);
    this.justReleased.add(code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.preset !== 'wasdMouse') return;
    if (e.button === 0) {
      this.mouseLeftDown = true;
      this.mouseLeftJustPressed = true;
    } else if (e.button === 2) {
      this.mouseRightJustPressed = true;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button === 0 && this.mouseLeftDown) {
      this.mouseLeftDown = false;
      this.mouseLeftJustReleased = true;
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.preset === 'wasdMouse') {
      e.preventDefault();
    }
  };

  private onBlur = () => {
    this.keys.clear();
    this.justPressed.clear();
    this.justReleased.clear();
    this.mouseLeftDown = false;
    this.mouseLeftJustPressed = false;
    this.mouseLeftJustReleased = false;
    this.mouseRightJustPressed = false;
    this.shootHold = 0;
  };

  constructor(canvas: HTMLCanvasElement, initialPreset?: ControlPreset) {
    this.canvas = canvas;
    this.preset = initialPreset ?? loadSavedControlPreset();
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  getPreset(): ControlPreset {
    return this.preset;
  }

  setPreset(preset: ControlPreset): void {
    this.preset = preset;
    this.mouseLeftDown = false;
    this.shootHold = 0;
    try {
      window.localStorage.setItem(STORAGE_KEY, preset);
    } catch {
      // ignore storage errors
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
  }

  poll(dt: number): FrameInput {
    let moveX = 0;
    let moveZ = 0;
    let turbo = false;
    let trickPressed = false;
    let shootDown = false;
    let shootJustPressed = false;
    let shootJustReleased = false;
    let passPressed = false;
    let gamebreakerPressed = false;

    if (this.preset === 'arcade') {
      // 2b Classic Arcade: Arrows + Z/X/C/A/S
      if (this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('ArrowRight')) moveX += 1;
      if (this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has('ArrowDown')) moveZ += 1;

      turbo = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyA');
      passPressed = this.justPressed.has('KeyZ');
      shootDown = this.keys.has('KeyX');
      shootJustPressed = this.justPressed.has('KeyX');
      shootJustReleased = this.justReleased.has('KeyX');
      trickPressed = this.justPressed.has('KeyC');
      gamebreakerPressed =
        this.justPressed.has('KeyS') ||
        (this.keys.has('KeyZ') && this.justPressed.has('KeyX')) ||
        (this.keys.has('KeyX') && this.justPressed.has('KeyZ'));
    } else if (this.preset === 'wasdMouse') {
      // 2a WASD + Mouse
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

      turbo = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      shootDown = this.mouseLeftDown || this.keys.has('Space');
      shootJustPressed = this.mouseLeftJustPressed || this.justPressed.has('Space');
      shootJustReleased = this.mouseLeftJustReleased || this.justReleased.has('Space');
      passPressed = this.mouseRightJustPressed;
      trickPressed = this.justPressed.has('KeyQ') || this.justPressed.has('KeyE');
      gamebreakerPressed = this.justPressed.has('KeyF');
    } else {
      // 2c Compact WASD (No Mouse)
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

      turbo = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      shootDown = this.keys.has('Space');
      shootJustPressed = this.justPressed.has('Space');
      shootJustReleased = this.justReleased.has('Space');
      passPressed = this.justPressed.has('KeyE');
      trickPressed = this.justPressed.has('KeyQ');
      gamebreakerPressed = this.justPressed.has('KeyF');
    }

    const mutePressed = this.justPressed.has('KeyM');
    const controlsPressed = this.justPressed.has('KeyH');
    let pausePressed = this.justPressed.has('Escape') || this.justPressed.has('KeyP');

    // Gamepad API always supported regardless of keyboard preset
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (gp) {
      if (Math.abs(gp.axes[0] ?? 0) > 0.2) moveX = gp.axes[0];
      if (Math.abs(gp.axes[1] ?? 0) > 0.2) moveZ = gp.axes[1];
      const b = gp.buttons.map((btn) => btn.pressed || btn.value > 0.4);
      const prev = (i: number) => Boolean(this.prevGpButtons[i]);
      const edge = (i: number) => b[i] && !prev(i);
      const rel = (i: number) => !b[i] && prev(i);

      if (b[7] || b[6]) turbo = true;
      if (edge(1)) trickPressed = true;
      if (b[2]) shootDown = true;
      if (edge(2)) shootJustPressed = true;
      if (rel(2)) shootJustReleased = true;
      if (edge(0)) passPressed = true;
      if (edge(3)) gamebreakerPressed = true;
      if (edge(9)) pausePressed = true;
      this.prevGpButtons = b;
    }

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    const holdBeforeRelease = this.shootHold;
    if (shootDown) {
      this.shootHold += dt;
    } else if (!shootJustReleased) {
      this.shootHold = 0;
    }

    const frame: FrameInput = {
      moveX,
      moveZ,
      turbo,
      trickPressed,
      shootDown,
      shootJustPressed,
      shootJustReleased,
      shootHoldTime: shootJustReleased ? holdBeforeRelease : this.shootHold,
      passPressed,
      gamebreakerPressed,
      mutePressed,
      controlsPressed,
      pausePressed,
    };

    if (shootJustReleased) {
      this.shootHold = 0;
    }

    this.justPressed.clear();
    this.justReleased.clear();
    this.mouseLeftJustPressed = false;
    this.mouseLeftJustReleased = false;
    this.mouseRightJustPressed = false;
    return frame;
  }
}
