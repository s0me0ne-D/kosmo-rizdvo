import { CONFIG } from '../config.js';
import { ITEM } from './Collectibles.js';

const BASE = {
  [ITEM.CANDY]: CONFIG.score.candy,
  [ITEM.BAUBLE]: CONFIG.score.bauble,
};

/**
 * Score and pickup combo. Items picked up within CONFIG.score.comboWindow
 * seconds of each other multiply their points: ×2, ×3, ×4 (comboMax).
 * Listens to 'collect' and emits 'score' { points, total, combo, item }.
 */
export class Score {
  constructor(bus) {
    this.bus = bus;
    this.reset();
    bus.on('collect', (item) => this.onCollect(item));
  }

  reset() {
    this.total = 0;
    this.combo = 0;
    this.lastPickup = -Infinity;
    this.time = 0;
    this.bus.emit('score', { points: 0, total: 0, combo: 0, item: null });
  }

  /** Advance the score clock (game time, pauses excluded). */
  update(dt) {
    this.time += dt;
    if (this.combo > 0 && this.time - this.lastPickup > CONFIG.score.comboWindow) {
      this.combo = 0;
      this.bus.emit('comboEnd');
    }
  }

  onCollect(item) {
    const inCombo = this.time - this.lastPickup <= CONFIG.score.comboWindow;
    this.combo = inCombo ? Math.min(this.combo + 1, CONFIG.score.comboMax) : 1;
    this.lastPickup = this.time;
    const points = (BASE[item.type] ?? 0) * this.combo;
    this.add(points, item);
  }

  add(points, item = null) {
    this.total += points;
    this.bus.emit('score', { points, total: this.total, combo: this.combo, item });
  }
}
