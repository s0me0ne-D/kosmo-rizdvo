import { DIR_VEC, OPPOSITE } from '../input/Input.js';

const DIRS = ['up', 'left', 'down', 'right']; // tie-break order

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
 * Direction that brings an enemy on (x, y) closest to `target` along the maze.
 * Never turns back (180°) unless it is the only way out.
 */
export function chooseDirection(grid, x, y, currentDir, target) {
  let options = openDirections(grid, x, y);
  if (options.length === 0) return null;
  if (currentDir && options.length > 1) options = options.filter((d) => d !== OPPOSITE[currentDir]);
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
