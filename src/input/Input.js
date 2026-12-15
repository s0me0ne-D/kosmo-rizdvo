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
    this.direction = null; // last requested direction since the previous consume
    this.fire = false;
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
  }
}
