import { CONFIG } from '../config.js';

const { tiles } = CONFIG;

export const ITEM = Object.freeze({ CANDY: 'candy', GIFT: 'gift' });

/**
 * Candies (.) and gifts (o) on the grid. Pure logic, no three.js.
 * An item is collected when the player is on its cell; emits 'collect'.
 */
export class Collectibles {
  constructor(grid, bus) {
    this.grid = grid;
    this.bus = bus;
    this.reset();
  }

  /** Re-read all items from the level. */
  reset() {
    // key "x,y" → { x, y, type, index, taken }
    this.items = new Map();
    this.list = [];
    const add = (cells, type) => {
      for (const c of cells) {
        const item = { x: c.x, y: c.y, home: { x: c.x, y: c.y }, type, index: this.list.length, taken: false, pull: 0 };
        this.items.set(`${c.x},${c.y}`, item);
        this.list.push(item);
      }
    };
    add(this.grid.findAll(tiles.CANDY), ITEM.CANDY);
    add(this.grid.findAll(tiles.GIFT), ITEM.GIFT);
    this.bus?.emit('itemsReset', this);
  }

  at(x, y) {
    const item = this.items.get(`${x},${y}`);
    return item && !item.taken ? item : null;
  }

  /** Collect whatever lies on the cell; returns the item or null. */
  collectAt(x, y) {
    const item = this.at(x, y);
    if (!item) return null;
    item.taken = true;
    this.bus?.emit('collect', item);
    return item;
  }

  /** Put a collected item back on the field at (x, y) (the boss drops a stolen gift). */
  relocate(item, x, y) {
    const oldKey = `${item.x},${item.y}`;
    if (this.items.get(oldKey) === item) this.items.delete(oldKey);
    item.x = x;
    item.y = y;
    item.taken = false;
    item.pull = 0;
    this.items.set(`${x},${y}`, item);
    this.bus?.emit('itemDropped', item);
  }

  /**
   * Magnet: items within `radius` cells of `pos` fly to the rocket
   * (item.pull goes 0 → 1 over pullTime seconds) and are collected on arrival.
   * With radius < 0 no new item starts, but those already flying arrive.
   */
  attract(pos, radius, dt, pullTime) {
    for (const item of this.list) {
      if (item.taken) continue;
      if (item.pull === 0 && Math.hypot(item.x - pos.x, item.y - pos.y) > radius) continue;
      item.pull = Math.min(1, item.pull + dt / pullTime);
      if (item.pull >= 1) {
        item.taken = true;
        item.pull = 0;
        this.bus?.emit('collect', item);
      }
    }
  }

  /** Items flying to the rocket drop back to their cells (the rocket was hit). */
  releasePull() {
    for (const item of this.list) item.pull = 0;
  }

  count(type) {
    return this.list.filter((i) => !i.taken && (!type || i.type === type)).length;
  }
}
