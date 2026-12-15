import { CONFIG } from '../config.js';

/**
 * Player ↔ enemy contact. Pure logic, no three.js.
 * A hit happens when their continuous positions are closer than
 * CONFIG.enemies.hitDistance cells (or the enemy's own hitDistance); emits 'hit' with the enemy.
 */
export function checkPlayerHit(player, enemies, bus) {
  if (player.invulnerable > 0) return null;
  const p = player.pos;
  for (const e of enemies) {
    if (e.harmless) continue;
    const q = e.pos;
    if (Math.hypot(p.x - q.x, p.y - q.y) < (e.hitDistance ?? CONFIG.enemies.hitDistance)) {
      bus.emit('hit', e);
      return e;
    }
  }
  return null;
}
