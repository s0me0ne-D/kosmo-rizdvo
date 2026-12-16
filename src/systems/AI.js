import { CONFIG } from '../config.js';
import { DIR_VEC, OPPOSITE } from '../input/Input.js';

const DIRS = ['up', 'left', 'down', 'right']; // tie-break order

export const ENEMY_TYPES = Object.freeze({
  CHASER: 'chaser', // red scarf: goes straight for the player
  AMBUSHER: 'ambusher', // blue scarf: aims a few cells ahead of the player
  WANDERER: 'wanderer', // yellow scarf: roams randomly, chases when close
});

/** Order in which types leave the nest; extra enemies repeat the list. */
export const SPAWN_ORDER = [ENEMY_TYPES.CHASER, ENEMY_TYPES.AMBUSHER, ENEMY_TYPES.WANDERER];

export const PHASE = Object.freeze({ SCATTER: 'scatter', CHASE: 'chase' });

/**
 * Breadth-first search over walkable cells from `target`.
 * Returns a distance map: dist[y][x] = steps to target (Infinity if unreachable).
 * Pure logic, no three.js.
 */
export function bfsDistances(grid, target) {
  const dist = Array.from({ length: grid.height }, () => new Array(grid.width).fill(Infinity));
  if (!grid.isWalkable(target.x, target.y)) return dist;
  dist[target.y][target.x] = 0;
  const queue = [target];
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    const d = dist[c.y][c.x] + 1;
    for (const n of grid.neighbors(c.x, c.y)) {
      if (d < dist[n.y][n.x]) {
        dist[n.y][n.x] = d;
        queue.push(n);
      }
    }
  }
  return dist;
}

/** Walkable directions from a cell. */
export function openDirections(grid, x, y) {
  return DIRS.filter((d) => grid.isWalkable(x + DIR_VEC[d].x, y + DIR_VEC[d].y));
}

/**
 * Next direction for an enemy on (x, y). Never turns back 180° unless it is
 * the only free way (dead end, or the way ahead is taken by another enemy).
 * With a target: the step closest to it along the maze.
 * Without a target (null): a random allowed direction.
 * `isBlocked(x, y)` marks cells taken by other enemies; null means "wait".
 */
export function chooseDirection(grid, x, y, currentDir, target, rand = Math.random, isBlocked = null) {
  let options = openDirections(grid, x, y);
  if (isBlocked) options = options.filter((d) => !isBlocked(x + DIR_VEC[d].x, y + DIR_VEC[d].y));
  if (options.length === 0) return null;
  if (currentDir && options.length > 1) options = options.filter((d) => d !== OPPOSITE[currentDir]);
  if (!target) return options[Math.floor(rand() * options.length)];
  const dist = bfsDistances(grid, target);
  let best = options[0];
  let bestD = Infinity;
  for (const d of options) {
    const v = DIR_VEC[d];
    const dd = dist[y + v.y][x + v.x];
    if (dd < bestD) {
      bestD = dd;
      best = d;
    }
  }
  return best;
}

/**
 * Direction that takes a frightened enemy furthest from `from` (the player),
 * by maze distance. Same 180° and blocking rules as chooseDirection.
 */
export function chooseFleeDirection(grid, x, y, currentDir, from, isBlocked = null) {
  let options = openDirections(grid, x, y);
  if (isBlocked) options = options.filter((d) => !isBlocked(x + DIR_VEC[d].x, y + DIR_VEC[d].y));
  if (options.length === 0) return null;
  if (currentDir && options.length > 1) options = options.filter((d) => d !== OPPOSITE[currentDir]);
  const dist = bfsDistances(grid, from);
  let best = options[0];
  let bestD = -1;
  for (const d of options) {
    const v = DIR_VEC[d];
    const dd = dist[y + v.y][x + v.x];
    if (dd > bestD) {
      bestD = dd;
      best = d;
    }
  }
  return best;
}

/** Walkable cell nearest (by BFS) to a grid corner, used as a scatter home. */
export function cornerCells(grid) {
  const corners = [
    { x: grid.width - 2, y: 1 }, // top-right: chaser
    { x: 1, y: 1 }, // top-left: ambusher
    { x: 1, y: grid.height - 2 }, // bottom-left: wanderer
    { x: grid.width - 2, y: grid.height - 2 }, // bottom-right: extra enemies
  ];
  return corners.map((c) => {
    let best = null;
    let bestD = Infinity;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        if (!grid.isWalkable(x, y)) continue;
        const d = Math.abs(x - c.x) + Math.abs(y - c.y);
        if (d < bestD) {
          bestD = d;
          best = { x, y };
        }
      }
    }
    return best;
  });
}

/** Up to `n` walkable cells ahead of the player in the direction it faces. */
function cellsAhead(grid, player, n) {
  const v = DIR_VEC[player.facing] ?? { x: 0, y: 0 };
  let x = player.x;
  let y = player.y;
  for (let i = 0; i < n; i++) {
    if (!grid.isWalkable(x + v.x, y + v.y)) break;
    x += v.x;
    y += v.y;
  }
  return { x, y };
}

/**
 * Target cell for an enemy, or null for a random walk.
 * @param ctx { grid, player, phase }
 */
export function targetFor(enemy, ctx) {
  const { grid, player, phase } = ctx;
  if (phase === PHASE.SCATTER) return enemy.corner;
  const p = { x: player.x, y: player.y };
  switch (enemy.type) {
    case ENEMY_TYPES.AMBUSHER:
      return cellsAhead(grid, player, CONFIG.enemies.ambushAhead);
    case ENEMY_TYPES.WANDERER: {
      const d = bfsDistances(grid, p)[enemy.y][enemy.x];
      return d <= CONFIG.enemies.wandererChaseRange ? p : null;
    }
    default:
      return p;
  }
}

/** Scatter ↔ chase timer shared by all enemies. */
export class EnemyPhases {
  constructor(bus) {
    this.bus = bus;
    this.reset();
  }

  reset() {
    this.phase = PHASE.SCATTER;
    this.time = CONFIG.enemies.scatterTime;
  }

  update(dt) {
    this.time -= dt;
    if (this.time > 0) return;
    this.phase = this.phase === PHASE.SCATTER ? PHASE.CHASE : PHASE.SCATTER;
    this.time = this.phase === PHASE.SCATTER ? CONFIG.enemies.scatterTime : CONFIG.enemies.chaseTime;
    this.bus?.emit('enemyPhase', this.phase);
  }
}
