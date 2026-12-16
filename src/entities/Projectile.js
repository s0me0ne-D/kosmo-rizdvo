import { CONFIG } from '../config.js';
import { DIR_VEC } from '../input/Input.js';

/**
 * Candy-cane rocket from the launcher power-up. Pure logic, no three.js.
 * Flies straight from the rocket in the direction it faces until it hits
 * a wall or an enemy.
 */
export class Projectile {
  /**
   * @param grid level Grid
   * @param from {x, y} continuous start position (grid units)
   * @param dir 'up' | 'down' | 'left' | 'right'
   * @param speed cells per second
   */
  constructor(grid, from, dir, speed) {
    this.grid = grid;
    this.x = from.x;
    this.y = from.y;
    this.dir = dir;
    this.speed = speed;
    this.alive = true;
    this.prev = { x: this.x, y: this.y };
  }

  get pos() {
    return { x: this.x, y: this.y };
  }

  /** Moves; dies at the first wall. */
  update(dt) {
    if (!this.alive) return;
    this.prev = this.pos;
    const v = DIR_VEC[this.dir];
    const step = this.speed * dt;
    const nx = this.x + v.x * step;
    const ny = this.y + v.y * step;
    // The nose is a third of a cell ahead of the centre; stop once it enters a wall.
    const noseX = Math.round(nx + v.x * 0.35);
    const noseY = Math.round(ny + v.y * 0.35);
    if (!this.grid.isWalkable(noseX, noseY)) {
      this.alive = false;
      return;
    }
    this.x = nx;
    this.y = ny;
  }

  /** First enemy it touches (skipping the ones in the nest or stunned), or null. */
  hitTest(enemies) {
    if (!this.alive) return null;
    for (const e of enemies) {
      if (e.harmless || e.defeated) continue;
      const q = e.pos;
      const reach = CONFIG.powerUps.launcher.hitDistance + (e.hitDistance ?? CONFIG.enemies.hitDistance) - CONFIG.enemies.hitDistance;
      if (Math.hypot(this.x - q.x, this.y - q.y) < reach) return e;
    }
    return null;
  }
}
