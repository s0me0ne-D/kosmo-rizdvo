import { CONFIG } from '../config.js';

const { tiles } = CONFIG;

// Up, right, down, left.
const DIRS = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

/**
 * Level grid parsed from an ASCII map. Pure logic: no three.js here.
 * Coordinates: x = column (left → right), y = row (top → bottom).
 */
export class Grid {
  /** @param {string} text level file contents */
  constructor(text, cellSize = CONFIG.grid.cellSize) {
    const lines = text.replace(/\r/g, '').split('\n');
    // Drop trailing empty lines but keep spaces inside the map.
    while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
    this.height = lines.length;
    this.width = Math.max(...lines.map((l) => l.length));
    this.cellSize = cellSize;
    // Short lines are padded with empty cells.
    this.cells = lines.map((l) => l.padEnd(this.width, tiles.EMPTY).split(''));
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x, y) {
    return this.inBounds(x, y) ? this.cells[y][x] : tiles.WALL;
  }

  set(x, y, ch) {
    if (this.inBounds(x, y)) this.cells[y][x] = ch;
  }

  /** Walls and the tree block movement; everything else can be walked on. */
  isWalkable(x, y) {
    const c = this.get(x, y);
    return c !== tiles.WALL && c !== tiles.TREE;
  }

  /** Walkable neighbouring cells (4 directions). */
  neighbors(x, y) {
    const out = [];
    for (const d of DIRS) {
      const nx = x + d.x;
      const ny = y + d.y;
      if (this.isWalkable(nx, ny)) out.push({ x: nx, y: ny });
    }
    return out;
  }

  /** All cells with the given symbol. */
  findAll(symbol) {
    const out = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.cells[y][x] === symbol) out.push({ x, y });
      }
    }
    return out;
  }

  /** First cell with the given symbol, or null. */
  find(symbol) {
    return this.findAll(symbol)[0] ?? null;
  }

  /** Grid cell centre → scene coordinates (board centred on the origin). */
  toWorld(x, y) {
    return {
      x: (x - (this.width - 1) / 2) * this.cellSize,
      z: (y - (this.height - 1) / 2) * this.cellSize,
    };
  }

  /** Board size in world units. */
  get worldWidth() {
    return this.width * this.cellSize;
  }

  get worldDepth() {
    return this.height * this.cellSize;
  }
}

export { DIRS };
