import { CONFIG } from '../config.js';

/**
 * Player ↔ enemy contact. Pure logic, no three.js.
 * A touch happens when their continuous positions are closer than
 * CONFIG.enemies.hitDistance cells (or the enemy's own hitDistance).
 * Game decides what it means: a lost life, or a knock during Festive spirit.
 */

/** Every enemy touching the rocket this step (several can reach it at once). */
export function touchingEnemies(player, enemies) {
  const p = player.pos;
  return enemies.filter((e) => {
    if (e.harmless) return false;
    const q = e.pos;
    return Math.hypot(p.x - q.x, p.y - q.y) < (e.hitDistance ?? CONFIG.enemies.hitDistance);
  });
}
