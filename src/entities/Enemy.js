import { CONFIG } from '../config.js';
import { DIR_VEC, OPPOSITE } from '../input/Input.js';
import { chooseDirection, chooseFleeDirection, targetFor, ENEMY_TYPES } from '../systems/AI.js';

/**
 * Koliuchka (enemy) on the grid. Pure logic, no three.js.
 * Moves continuously from cell to cell; at every cell centre it asks the AI
 * for its target (depends on type and phase) and the next direction.
 */
export class Enemy {
  /**
   * @param grid level Grid
   * @param nest {x, y} cell where it spawns and returns after a hit
   * @param opts { type, corner {x,y} for scatter, speed (cells/s), delay (s in the nest) }
   */
  constructor(grid, nest, opts = {}) {
    this.grid = grid;
    this.nest = nest;
    this.type = opts.type ?? ENEMY_TYPES.CHASER;
    this.corner = opts.corner ?? nest;
    this.speed = opts.speed ?? CONFIG.enemies.speed;
    this.startDelay = opts.delay ?? CONFIG.enemies.firstExitDelay;
    this.target = null;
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
    this.stun = 0; // seconds standing still after a launcher hit (harmless meanwhile)
    this.vanishDelay = null; // after the stun: back to the nest for this many seconds
    this.frightened = false; // "Festive spirit" power-up: flees and can be knocked
    this.recovered = false; // already knocked during the current spirit
    this.speedFactor = 1;
  }

  /** Start or stop fleeing; on start it turns back at once. */
  setFrightened(on) {
    if (on === this.frightened) return;
    this.frightened = on;
    this.speedFactor = on ? CONFIG.powerUps.spirit.enemySpeedFactor : 1;
    if (on && this.dir && !this.inNest) {
      const v = DIR_VEC[this.dir];
      this.x += v.x;
      this.y += v.y;
      this.progress = 1 - this.progress;
      this.dir = this.facing = OPPOSITE[this.dir];
    }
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

  /** True if this enemy (out of the nest) stands on or is moving into (x, y). */
  occupies(x, y) {
    if (this.inNest) return false;
    if (this.x === x && this.y === y) return true;
    if (!this.dir) return false;
    const v = DIR_VEC[this.dir];
    return this.x + v.x === x && this.y + v.y === y;
  }

  #blockedBy(ctx) {
    const others = (ctx.enemies ?? []).filter((e) => e !== this);
    return (x, y) => others.some((e) => e.occupies(x, y));
  }

  /** Target cell for the AI; subclasses (the boss) override it. */
  pickTarget(ctx) {
    return targetFor(this, ctx);
  }

  /** Called whenever the enemy arrives at a cell centre (before re-planning). */
  onCell(_ctx) {}

  /** Can it hurt the player right now? */
  get harmless() {
    return this.inNest || this.stun > 0;
  }

  /** Launcher hit: stunned for `stunTime`, then vanishes to the nest and comes out `returnAfter` s after the hit. */
  knockOut(stunTime, returnAfter) {
    this.setFrightened(false);
    this.stun = stunTime;
    this.vanishDelay = Math.max(0, returnAfter - stunTime);
  }

  #plan(ctx, currentDir) {
    if (this.frightened) {
      this.target = null;
      const from = { x: ctx.player.x, y: ctx.player.y };
      return chooseFleeDirection(this.grid, this.x, this.y, currentDir, from, this.#blockedBy(ctx));
    }
    this.target = this.pickTarget(ctx);
    return chooseDirection(this.grid, this.x, this.y, currentDir, this.target, Math.random, this.#blockedBy(ctx));
  }

  /** @param ctx { grid, player, phase, enemies } */
  update(dt, ctx) {
    this.prev = this.pos;
    if (this.stun > 0) {
      this.stun -= dt;
      if (this.stun <= 0 && this.vanishDelay != null) this.reset(this.vanishDelay);
      return;
    }
    if (this.wait > 0) {
      this.wait -= dt;
      // Leave the nest only when its exit cell is free.
      if (this.wait <= 0 && this.#blockedBy(ctx)(this.x, this.y)) this.wait = 0.1;
      return;
    }
    if (!this.dir) {
      this.onCell(ctx);
      this.dir = this.#plan(ctx, null);
      if (!this.dir) return;
      this.facing = this.dir;
    }
    this.progress += this.speed * this.speedFactor * dt;
    while (this.progress >= 1) {
      const v = DIR_VEC[this.dir];
      this.x += v.x;
      this.y += v.y;
      this.progress -= 1;
      this.onCell(ctx);
      // Re-plan at every cell, so the path follows the player.
      const next = this.#plan(ctx, this.dir);
      if (!next) {
        this.dir = null;
        this.progress = 0;
        break;
      }
      this.dir = this.facing = next;
    }
  }
}
