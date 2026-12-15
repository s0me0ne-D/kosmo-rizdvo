import { CONFIG } from '../config.js';
import { DIR_VEC, OPPOSITE } from '../input/Input.js';

/**
 * Player rocket on the grid. Pure logic, no three.js.
 *
 * Moves from cell centre to cell centre. A turn pressed early is buffered and
 * performed at the next cell where it is possible; reversing is instant.
 * The rocket stops in front of a wall.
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
    this.dir = null; // current movement direction, null = standing
    this.facing = 'up'; // last direction, for the model
    this.next = null; // buffered turn
    this.progress = 0; // 0..1 between (x, y) and the next cell
    this.prev = { x: this.x, y: this.y };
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

  /** Queue a direction from input. */
  request(dir) {
    if (!dir) return;
    if (this.dir && dir === OPPOSITE[this.dir]) {
      // Instant U-turn: the target cell becomes the cell we come from.
      const v = DIR_VEC[this.dir];
      this.x += v.x;
      this.y += v.y;
      this.progress = 1 - this.progress;
      this.dir = dir;
      this.facing = dir;
      this.next = null;
      return;
    }
    this.next = dir;
  }

  update(dt) {
    this.prev = this.pos;

    // Standing still: start moving as soon as a free direction is requested.
    if (!this.dir) {
      if (this.next && this.canGo(this.next)) {
        this.dir = this.facing = this.next;
        this.next = null;
      } else {
        return;
      }
    }

    this.progress += this.speed * dt;
    while (this.progress >= 1) {
      // Arrived at the centre of the next cell.
      const v = DIR_VEC[this.dir];
      this.x += v.x;
      this.y += v.y;
      this.progress -= 1;

      if (this.next && this.next !== this.dir && this.canGo(this.next)) {
        this.dir = this.facing = this.next; // buffered turn
        this.next = null;
      } else if (this.next === this.dir) {
        this.next = null;
      }
      if (!this.canGo(this.dir)) {
        // Wall ahead: stop exactly on the cell centre.
        this.facing = this.dir;
        this.dir = null;
        this.progress = 0;
        break;
      }
    }
  }
}
