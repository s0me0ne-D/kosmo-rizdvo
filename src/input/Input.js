import { CONFIG } from '../config.js';

/** Direction commands shared by every input source (keyboard now, touch later). */
export const DIR = Object.freeze({
  UP: 'up',
  DOWN: 'down',
  LEFT: 'left',
  RIGHT: 'right',
});

/** Grid deltas for each direction (y grows downwards, like the level file). */
export const DIR_VEC = Object.freeze({
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
});

export const OPPOSITE = Object.freeze({ up: 'down', down: 'up', left: 'right', right: 'left' });

/**
 * Single command stream for the game. Sources push commands; the game
 * reads them once per logic step with consume().
 */
export class Input {
  constructor() {
    this.direction = null; // last pressed direction since the previous consume
    this.fire = false;
    this.heldStack = []; // directions currently held, most recent last
    this.heldSince = 0;
  }

  /**
   * Most recently pressed direction that has been held longer than
   * CONFIG.player.repeatDelay, or null. A short tap therefore never
   * counts as "held" and moves exactly one cell.
   */
  get held() {
    const dir = this.heldStack[this.heldStack.length - 1];
    if (!dir) return null;
    return performance.now() - this.heldSince >= CONFIG.player.repeatDelay * 1000 ? dir : null;
  }

  setHeld(dir, down) {
    this.heldStack = this.heldStack.filter((d) => d !== dir);
    if (down) {
      this.heldStack.push(dir);
      this.heldSince = performance.now();
    }
  }

  pushDirection(dir) {
    this.direction = dir;
  }

  pushFire() {
    this.fire = true;
  }

  /** Returns and clears the pending commands. */
  consume() {
    const cmd = { direction: this.direction, fire: this.fire };
    this.direction = null;
    this.fire = false;
    return cmd;
  }

  /** Drop pending commands (e.g. the key that started the game). */
  clear() {
    this.direction = null;
    this.fire = false;
    this.heldStack = [];
  }
}
