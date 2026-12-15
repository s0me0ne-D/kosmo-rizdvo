import { CONFIG } from '../config.js';
import { Enemy } from './Enemy.js';
import { ITEM } from '../systems/Collectibles.js';
import { bfsDistances } from '../systems/AI.js';

export const BOSS_MODE = Object.freeze({
  STEAL: 'steal', // heading to the tree to take a bauble
  FLEE: 'flee', // carrying a bauble to the edge of the map
  CHASE: 'chase', // hunting the player until the next theft
});

/** Health for a cycle (cycles arrive in step 21; cycle 1 until then). */
export function bossHealth(cycle = 1) {
  const b = CONFIG.boss;
  return Math.min(b.health + (cycle - 1) * b.healthPerCycle, b.maxHealth);
}

/**
 * Svarliuk, the boss. Pure logic, no three.js.
 * Slower than the Koliuchky, but dashes now and then. He walks to the tree,
 * steals one bauble, carries it to the edge of the map and drops it there,
 * then hunts the player for a while and goes stealing again.
 * A hit stuns him; a stolen bauble then goes back to the tree.
 *
 * Events: bossSpawn, bossSteal(item), bossDrop(item), bossReturn({item, x, y}),
 * bossHit({health, max}), bossDefeated.
 */
export class Boss extends Enemy {
  /**
   * @param opts { bus, treeCells [{x,y}], edgeCells [{x,y}], health, speed, delay }
   */
  constructor(grid, nest, opts = {}) {
    super(grid, nest, {
      type: 'boss',
      speed: opts.speed ?? CONFIG.enemies.speed * CONFIG.boss.speedFactor,
      delay: opts.delay ?? CONFIG.boss.spawnDelay,
    });
    this.bus = opts.bus;
    this.treeCells = opts.treeCells ?? [];
    this.edgeCells = opts.edgeCells ?? [];
    this.maxHealth = opts.health ?? bossHealth(1);
    this.health = this.maxHealth;
    this.hitDistance = CONFIG.boss.hitDistance;
    this.baseSpeed = this.speed;
    this.announced = false;
    this.defeated = false;
    this.carrying = null;
    this.resetState();
  }

  /** @private */
  resetState() {
    this.mode = BOSS_MODE.STEAL;
    this.cooldown = 0;
    this.stun = 0;
    this.dashTimer = CONFIG.boss.dashEvery;
    this.dash = 0;
    this.goal = null;
  }

  /** Back to the nest (after catching the player); a carried bauble returns to the tree. */
  reset(delay = this.startDelay) {
    // Also called from Enemy's constructor, before the boss fields exist.
    if (this.carrying) this.returnBauble();
    super.reset(delay);
    if (this.treeCells) this.resetState();
  }

  get harmless() {
    return this.inNest || this.stun > 0 || this.defeated;
  }

  get dashing() {
    return this.dash > 0;
  }

  /** One hit (a rocket later; DEV key B for now). Returns true if it defeated him. */
  hit() {
    if (this.inNest || this.defeated) return false;
    this.health = Math.max(0, this.health - 1);
    this.returnBauble();
    this.stun = CONFIG.boss.stunTime;
    this.mode = BOSS_MODE.CHASE;
    this.cooldown = CONFIG.boss.stealCooldown;
    this.bus?.emit('bossHit', { health: this.health, max: this.maxHealth });
    if (this.health === 0) {
      this.defeated = true;
      this.bus?.emit('bossDefeated', this);
      return true;
    }
    return false;
  }

  /** @private */
  returnBauble() {
    if (!this.carrying) return;
    const item = this.carrying;
    this.carrying = null;
    this.bus?.emit('bossReturn', { item, x: this.x, y: this.y });
  }

  /** Baubles hanging on the tree (collected, not carried away). */
  #treeBaubles(items) {
    return items.list.filter((i) => i.type === ITEM.BAUBLE && i.taken && i !== this.carrying);
  }

  #nearest(cells) {
    if (cells.length === 0) return null;
    const dist = bfsDistances(this.grid, { x: this.x, y: this.y });
    return cells.reduce((best, c) => (dist[c.y][c.x] < dist[best.y][best.x] ? c : best), cells[0]);
  }

  /** A free edge cell far from the tree and the player, where the bauble will drop. */
  #dropCell(ctx) {
    const { items, player } = ctx;
    const tree = this.treeCells[0] ?? { x: this.x, y: this.y };
    const fromTree = bfsDistances(this.grid, tree);
    const free = this.edgeCells.filter(
      (c) => !items.at(c.x, c.y) && !(c.x === player.x && c.y === player.y) && fromTree[c.y][c.x] < Infinity,
    );
    if (free.length === 0) return null;
    const far = Math.max(...free.map((c) => fromTree[c.y][c.x]));
    const pool = free.filter((c) => fromTree[c.y][c.x] >= far * 0.6);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  pickTarget(ctx) {
    if (this.mode === BOSS_MODE.STEAL) {
      this.goal ??= this.#nearest(this.treeCells);
      if (this.goal) return this.goal;
    }
    if (this.mode === BOSS_MODE.FLEE && this.goal) return this.goal;
    return { x: ctx.player.x, y: ctx.player.y };
  }

  onCell(ctx) {
    const here = (c) => c && c.x === this.x && c.y === this.y;
    if (this.mode === BOSS_MODE.STEAL && here(this.goal)) {
      const onTree = this.#treeBaubles(ctx.items);
      const drop = onTree.length ? this.#dropCell(ctx) : null;
      if (!drop) {
        // Nothing to steal yet: hunt the player and try again later.
        this.mode = BOSS_MODE.CHASE;
        this.cooldown = CONFIG.boss.stealCooldown / 2;
        this.goal = null;
        return;
      }
      this.carrying = onTree[onTree.length - 1];
      this.mode = BOSS_MODE.FLEE;
      this.goal = drop;
      this.bus?.emit('bossSteal', this.carrying);
    } else if (this.mode === BOSS_MODE.FLEE && here(this.goal)) {
      const item = this.carrying;
      this.carrying = null;
      if (item && !ctx.items.at(this.x, this.y)) ctx.items.relocate(item, this.x, this.y);
      else if (item) this.bus?.emit('bossReturn', { item, x: this.x, y: this.y });
      if (item) this.bus?.emit('bossDrop', item);
      this.mode = BOSS_MODE.CHASE;
      this.cooldown = CONFIG.boss.stealCooldown;
      this.goal = null;
    }
  }

  /** @param ctx { grid, player, phase, enemies, items } */
  update(dt, ctx) {
    if (this.defeated) return;
    const wasInNest = this.inNest;
    if (!wasInNest) {
      // Dash: every dashEvery seconds, dashTime seconds at dashFactor speed.
      if (this.dash > 0) this.dash -= dt;
      else if ((this.dashTimer -= dt) <= 0) {
        this.dash = CONFIG.boss.dashTime;
        this.dashTimer = CONFIG.boss.dashEvery;
      }
      if (this.mode === BOSS_MODE.CHASE && (this.cooldown -= dt) <= 0) {
        this.mode = BOSS_MODE.STEAL;
        this.goal = null;
      }
    }
    this.speed = this.baseSpeed * (this.dash > 0 ? CONFIG.boss.dashFactor : 1);
    if (this.stun > 0) {
      this.prev = this.pos;
      this.stun -= dt;
      return;
    }
    super.update(dt, ctx);
    if (wasInNest && !this.inNest && !this.announced) {
      this.announced = true;
      this.bus?.emit('bossSpawn', this);
    }
  }
}
