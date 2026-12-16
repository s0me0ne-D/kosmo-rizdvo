import { CONFIG } from '../config.js';

/**
 * Player ↔ enemy contact. Pure logic, no three.js.
 * A touch happens when their continuous positions are closer than
 * CONFIG.enemies.hitDistance cells (or the enemy's own hitDistance).
 * Game decides what it means: a lost life, or a knock during Festive spirit.
 */
/** First enemy touching the player (frightened ones too), ignoring invulnerability. */
export function touchingEnemy(player, enemies) {
  const p = player.pos;
  for (const e of enemies) {
    if (e.harmless) continue;
    const q = e.pos;
    if (Math.hypot(p.x - q.x, p.y - q.y) < (e.hitDistance ?? CONFIG.enemies.hitDistance)) return e;
  }
  return null;
}
