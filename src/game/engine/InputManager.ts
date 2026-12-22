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

export class InputManager {
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private justReleased = new Set<string>();
  private shootHold = 0;
  private prevGpButtons: boolean[] = [];

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
      ].includes(code)
    ) {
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

  private onBlur = () => {
    this.keys.clear();
    this.justPressed.clear();
    this.justReleased.clear();
    this.shootHold = 0;
  };

  constructor() {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  poll(dt: number): FrameInput {
    let moveX = 0;
    let moveZ = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

    let turbo = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    let trickPressed = this.justPressed.has('KeyJ') || this.justPressed.has('KeyQ');
    let shootDown = this.keys.has('Space') || this.keys.has('KeyK');
    let shootJustPressed = this.justPressed.has('Space') || this.justPressed.has('KeyK');
    let shootJustReleased = this.justReleased.has('Space') || this.justReleased.has('KeyK');
    let passPressed = this.justPressed.has('KeyL') || this.justPressed.has('KeyE');
    let gamebreakerPressed = this.justPressed.has('KeyG') || this.justPressed.has('Enter');
    const mutePressed = this.justPressed.has('KeyM');
    const controlsPressed = this.justPressed.has('KeyH');
    let pausePressed = this.justPressed.has('Escape') || this.justPressed.has('KeyP');

    // Optional HTML5 Gamepad API polling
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
      if (edge(1)) trickPressed = true; // B/Circle
      if (b[2]) shootDown = true; // X/Square
      if (edge(2)) shootJustPressed = true;
      if (rel(2)) shootJustReleased = true;
      if (edge(0)) passPressed = true; // A/Cross
      if (edge(3)) gamebreakerPressed = true; // Y/Triangle
      if (edge(9)) pausePressed = true; // Start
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
    return frame;
  }
}
