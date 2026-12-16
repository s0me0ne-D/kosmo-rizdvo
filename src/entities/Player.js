import { CONFIG } from '../config.js';
import { DIR_VEC, OPPOSITE } from '../input/Input.js';

/**
 * Player rocket on the grid. Pure logic, no three.js.
 *
 * Maze-chase movement: a direction press sets the way the rocket flies and
 * it keeps going, cell after cell, until it meets a wall or the player picks
 * another direction. A turn pressed early is remembered and taken at the
 * first cell where it is possible; turning back happens at once. Speed is
 * this.speed (set per round by Game, see playerSpeed()).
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
    this.dir = null; // direction of travel, null = standing
    this.facing = 'up'; // last direction, for the model
    this.wanted = null; // turn pressed but not possible yet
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

  /** A direction press: fly that way now, or as soon as the maze allows. */
  request(dir) {
    if (!dir) return;
    if (!this.dir) {
      this.facing = dir;
      if (this.canGo(dir)) {
        this.dir = dir;
        this.progress = 0;
        this.wanted = null;
      } else {
        this.wanted = dir;
      }
    } else if (dir === OPPOSITE[this.dir]) {
      // Turning back mid-glide heads back to the cell we came from.
      const v = DIR_VEC[this.dir];
      this.x += v.x;
      this.y += v.y;
      this.progress = 1 - this.progress;
      this.dir = this.facing = dir;
      this.wanted = null;
    } else if (dir !== this.dir) {
      this.wanted = dir;
    } else {
      this.wanted = null;
    }
  }

  /** @param dt logic step, seconds */
  update(dt) {
    this.prev = this.pos;
    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - dt);

    if (!this.dir) {
      // Standing in front of a wall: take the remembered turn once it opens.
      if (this.wanted && this.canGo(this.wanted)) this.request(this.wanted);
      if (!this.dir) return;
    }

    this.progress += this.speed * dt;
    while (this.progress >= 1) {
      // Reached the centre of the next cell: turn, go on, or stop at a wall.
      const v = DIR_VEC[this.dir];
      this.x += v.x;
      this.y += v.y;
      this.progress -= 1;
      if (this.wanted && this.canGo(this.wanted)) {
        this.dir = this.facing = this.wanted;
        this.wanted = null;
      } else if (!this.canGo(this.dir)) {
        this.dir = null;
        this.progress = 0;
        return;
      }
    }
  }
}
