import { CONFIG } from '../config.js';

/**
 * Player ↔ enemy contact. Pure logic, no three.js.
 * A hit happens when their continuous positions are closer than
 * CONFIG.enemies.hitDistance cells; emits 'hit' with the enemy.
 */
export function checkPlayerHit(player, enemies, bus) {
  if (player.invulnerable > 0) return null;
  const p = player.pos;
  for (const e of enemies) {
    if (e.inNest) continue;
    const q = e.pos;
    if (Math.hypot(p.x - q.x, p.y - q.y) < CONFIG.enemies.hitDistance) {
      bus.emit('hit', e);
      return e;
    }
  }
  return null;
}
