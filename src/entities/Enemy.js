import { CONFIG } from '../config.js';
import { DIR_VEC } from '../input/Input.js';
import { chooseDirection } from '../systems/AI.js';

/**
 * Koliuchka (enemy) on the grid. Pure logic, no three.js.
 * Moves continuously from cell to cell; at every cell centre it asks the AI
 * for the next direction towards its target.
 */
export class Enemy {
  /**
   * @param grid level Grid
   * @param nest {x, y} cell where it spawns and returns after a hit
   * @param opts { type, speed (cells/s), delay (s in the nest before leaving) }
   */
  constructor(grid, nest, opts = {}) {
    this.grid = grid;
    this.nest = nest;
    this.type = opts.type ?? 'chaser';
    this.speed = opts.speed ?? CONFIG.enemies.speed;
    this.startDelay = opts.delay ?? CONFIG.enemies.firstExitDelay;
    this.reset();
  }

  /** Back to the nest, waiting `delay` seconds before leaving. */
  reset(delay = this.startDelay) {
    this.x = this.nest.x;
    this.y = this.nest.y;
    this.dir = null;
    this.facing = 'down';
    this.progress = 0;
    this.wait = delay;
    this.prev = { x: this.x, y: this.y };
  }

  get pos() {
    const v = this.dir ? DIR_VEC[this.dir] : { x: 0, y: 0 };
    return { x: this.x + v.x * this.progress, y: this.y + v.y * this.progress };
  }

  get moving() {
    return this.dir !== null;
  }

  get inNest() {
    return this.wait > 0;
  }

  /** @param target {x, y} cell to chase */
  update(dt, target) {
    this.prev = this.pos;
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    if (!this.dir) {
      this.dir = chooseDirection(this.grid, this.x, this.y, null, target);
      if (!this.dir) return;
      this.facing = this.dir;
    }
    this.progress += this.speed * dt;
    while (this.progress >= 1) {
      const v = DIR_VEC[this.dir];
      this.x += v.x;
      this.y += v.y;
      this.progress -= 1;
      // Re-plan at every cell, so the path follows the player.
      const next = chooseDirection(this.grid, this.x, this.y, this.dir, target);
      if (!next) {
        this.dir = null;
        this.progress = 0;
        break;
      }
      this.dir = this.facing = next;
    }
  }
}
