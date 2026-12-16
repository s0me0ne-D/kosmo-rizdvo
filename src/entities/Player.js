import { CONFIG } from '../config.js';
import { DIR_VEC, OPPOSITE } from '../input/Input.js';

/**
 * Player rocket on the grid. Pure logic, no three.js.
 *
 * Step movement: every key press moves the rocket exactly one cell, with a
 * smooth glide at this.speed (set per round by Game, see playerSpeed()). One press made during a glide is
 * remembered and performed right after it. Pressing into a wall only turns
 * the rocket. Holding a key repeats steps (CONFIG.player.holdToRepeat).
 */
export class Player {
  constructor(grid, start) {
    this.grid = grid;
    this.speed = CONFIG.player.speed; // cells per second
    this.reset(start);
  }

  reset(start) {
    this.x = start.x; // cell the rocket is leaving (or standing on)
    this.y = start.y;
    this.dir = null; // direction of the current step, null = standing
    this.facing = 'up'; // last direction, for the model
    this.queued = null; // one step pressed during the current glide
    this.progress = 0; // 0..1 between (x, y) and the next cell
    this.prev = { x: this.x, y: this.y };
    this.invulnerable = 0; // seconds left after losing a life
  }

  /** Continuous position in grid units. */
  get pos() {
    const v = this.dir ? DIR_VEC[this.dir] : { x: 0, y: 0 };
    return { x: this.x + v.x * this.progress, y: this.y + v.y * this.progress };
  }

  get moving() {
    return this.dir !== null;
  }

  canGo(dir, x = this.x, y = this.y) {
    const v = DIR_VEC[dir];
    return this.grid.isWalkable(x + v.x, y + v.y);
  }

  /** One key press = one step. */
  request(dir) {
    if (!dir) return;
    if (!this.dir) {
      this.#startStep(dir);
    } else if (dir === OPPOSITE[this.dir]) {
      // Turning back mid-glide returns to the cell we came from.
      const v = DIR_VEC[this.dir];
      this.x += v.x;
      this.y += v.y;
      this.progress = 1 - this.progress;
      this.dir = this.facing = dir;
      this.queued = null;
    } else {
      this.queued = dir;
    }
  }

  #startStep(dir) {
    this.facing = dir;
    if (this.canGo(dir)) {
      this.dir = dir;
      this.progress = 0;
    }
  }

  /**
   * @param dt logic step, seconds
   * @param held direction key currently held (for repeat), or null
   */
  update(dt, held = null) {
    this.prev = this.pos;
    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - dt);

    if (!this.dir) {
      if (held && CONFIG.player.holdToRepeat) this.#startStep(held);
      if (!this.dir) return;
    }

    this.progress += this.speed * dt;
    if (this.progress >= 1) {
      // Arrived at the centre of the next cell: the step is done.
      const v = DIR_VEC[this.dir];
      this.x += v.x;
      this.y += v.y;
      this.progress = 0;
      this.dir = null;
      const next = this.queued ?? (CONFIG.player.holdToRepeat ? held : null);
      this.queued = null;
      if (next) this.#startStep(next);
    }
  }
}
