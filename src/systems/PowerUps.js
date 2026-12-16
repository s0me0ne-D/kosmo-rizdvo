import { CONFIG } from '../config.js';
import { bfsDistances } from './AI.js';

export const POWER = Object.freeze({
  TURBO: 'turbo', // the rocket flies faster
  SPIRIT: 'spirit', // "Festive spirit": enemies get scared and can be knocked
  MAGNET: 'magnet', // nearby items fly to the rocket
  LAUNCHER: 'launcher', // candy-cane rockets: 3 shots or 10 s
});

export const POWER_ORDER = [POWER.TURBO, POWER.SPIRIT, POWER.MAGNET, POWER.LAUNCHER];

/**
 * Stars and their power-ups. Pure logic, no three.js.
 * A star appears every 20–25 s on a free cell away from the player and
 * vanishes after 10 s. Picking it up gives points and one random effect;
 * only one effect is active at a time (a new one replaces the old).
 *
 * Events: starSpawn(star), starGone, starPickup(star), powerUp({type, time}), powerUpEnd(type).
 */
export class PowerUps {
  constructor(grid, bus, rand = Math.random) {
    this.grid = grid;
    this.bus = bus;
    this.rand = rand;
    this.reset();
  }

  reset() {
    this.star = null; // { x, y, ttl }
    this.timer = this.#nextDelay();
    this.end();
  }

  #nextDelay() {
    const p = CONFIG.powerUps;
    return p.starEveryMin + this.rand() * (p.starEveryMax - p.starEveryMin);
  }

  /** Active effect type or null. */
  get type() {
    return this.active?.type ?? null;
  }

  is(type) {
    return this.active?.type === type;
  }

  /** 1 → 0 share of the effect time left (for the HUD timer). */
  get remaining() {
    return this.active ? this.active.time / this.active.duration : 0;
  }

  /** Stop the current effect (also on losing a life and on a new round). */
  end() {
    if (!this.active) return;
    const { type } = this.active;
    this.active = null;
    this.bus?.emit('powerUpEnd', type);
  }

  activate(type) {
    this.end();
    const duration = CONFIG.powerUps[type].time;
    this.active = { type, time: duration, duration };
    if (type === POWER.LAUNCHER) this.active.shots = CONFIG.powerUps.launcher.shots;
    this.bus?.emit('powerUp', { type, time: duration });
  }

  /** Shots left with the launcher (0 without it). */
  get shots() {
    return this.is(POWER.LAUNCHER) ? this.active.shots : 0;
  }

  /** Use one launcher shot; the effect ends with the last one. Returns false if there is none. */
  useShot() {
    if (!this.shots) return false;
    this.active.shots--;
    if (this.active.shots === 0) this.end();
    return true;
  }

  /** Random cell for a star: walkable, not blocked (nest), ≥ starMinDistance maze steps from the player. */
  #pickCell(player, blocked) {
    const dist = bfsDistances(this.grid, { x: player.x, y: player.y });
    const pool = [];
    for (let y = 0; y < this.grid.height; y++) {
      for (let x = 0; x < this.grid.width; x++) {
        if (!this.grid.isWalkable(x, y) || blocked(x, y)) continue;
        const d = dist[y][x];
        if (d >= CONFIG.powerUps.starMinDistance && d < Infinity) pool.push({ x, y });
      }
    }
    return pool.length ? pool[Math.floor(this.rand() * pool.length)] : null;
  }

  /**
   * @param ctx { player, blocked(x, y) } — blocked marks cells to avoid (the nest).
   */
  update(dt, ctx) {
    const { player } = ctx;
    if (this.active) {
      this.active.time -= dt;
      if (this.active.time <= 0) this.end();
    }

    if (this.star) {
      this.star.ttl -= dt;
      if (player.x === this.star.x && player.y === this.star.y) {
        const star = this.star;
        this.star = null;
        this.timer = this.#nextDelay();
        this.bus?.emit('starPickup', star);
        this.activate(POWER_ORDER[Math.floor(this.rand() * POWER_ORDER.length)]);
      } else if (this.star.ttl <= 0) {
        this.star = null;
        this.timer = this.#nextDelay();
        this.bus?.emit('starGone');
      }
      return;
    }

    this.timer -= dt;
    if (this.timer > 0) return;
    const cell = this.#pickCell(player, ctx.blocked ?? (() => false));
    if (!cell) {
      this.timer = 1; // try again soon
      return;
    }
    this.star = { ...cell, ttl: CONFIG.powerUps.starLifetime };
    this.bus?.emit('starSpawn', this.star);
  }
}
