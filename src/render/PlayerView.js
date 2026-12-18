import * as THREE from 'three';
import { heroById } from './heroes/index.js';
import { Sparkles } from './heroes/Sparkles.js';

// Yaw (rotation around Y) that points the hero's nose (+Z of the model) along each direction.
const YAW = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };

const ZERO = new THREE.Vector3();
const HOVER = 0.5; // height above the ground
const MODEL_SCALE = 1.4; // placeholder is drawn a bit larger than a cell for readability
const TURN_SPEED = 14; // how fast the model turns to the new heading
const MAX_BANK = 0.5; // radians of roll while turning

// Built heroes, kept so that a new map or switching back to a hero doesn't build
// (and compile) it all over again. Only one PlayerView shows a hero at a time.
const built = new Map();
export function buildHero(id, s) {
  const key = `${id}@${s}`;
  if (!built.has(key)) built.set(key, heroById(id).build(s));
  return built.get(key);
}

/** Shortest signed angle from a to b. */
function angleDelta(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/**
 * The player's hero (the cosmonaut's rocket, Santa's sleigh or Rudolph), made of
 * primitives. Reads the Player's state and shows it; never changes game logic.
 */
export class PlayerView {
  /**
   * @param scene
   * @param grid
   * @param {string} heroId one of HEROES (astronaut, santa, reindeer)
   */
  constructor(scene, grid, heroId) {
    this.grid = grid;
    this.root = new THREE.Group();
    this.root.name = 'player';

    // Inner group carries the bob/bank so the root only holds the position.
    this.body = new THREE.Group();
    this.body.scale.setScalar(MODEL_SCALE);
    this.root.add(this.body);

    const s = grid.cellSize;
    this.heroId = heroById(heroId).id;
    this.hero = buildHero(this.heroId, s);
    this.body.add(this.hero.model);
    // One light that never leaves the scene or gets hidden (only dimmed to 0): adding,
    // removing or hiding a light makes three.js recompile every material, a long freeze.
    const l = this.hero.light;
    this.light = new THREE.PointLight(l.color, 0, l.distance, 2);
    scene.add(this.light);
    // Santa and Rudolph leave magic dust behind; it lives in the scene so it stays where it fell.
    this.sparkles = this.hero.trail ? new Sparkles(scene) : null;
    this.at = new THREE.Vector3();

    // Magnet power-up: a soft golden ring around the hero.
    this.magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55 * s, 0.025 * s, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.7 }),
    );
    this.magnetRing.rotation.x = Math.PI / 2;
    this.magnetRing.visible = false;
    this.root.add(this.magnetRing);
    // Launcher power-up: a small striped tube along the right side.
    this.launcher = new THREE.Group();
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05 * s, 0.05 * s, 0.32 * s, 10),
      new THREE.MeshStandardMaterial({ color: 0xe8384f, roughness: 0.4 }),
    );
    tube.rotation.x = Math.PI / 2;
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.055 * s, 0.015 * s, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }),
    );
    band.position.z = 0.08 * s;
    this.launcher.add(tube, band);
    this.launcher.position.copy(this.hero.launcher);
    this.launcher.visible = false;
    tube.castShadow = band.castShadow = true;
    this.body.add(this.launcher);
    this.power = null; // active power-up type, set by Game

    this.yaw = YAW.up;
    this.bank = 0;
    this.time = 0;
    scene.add(this.root);
  }

  set visible(v) {
    this.root.visible = v;
    if (this.sparkles) this.sparkles.visible = v;
  }

  /** Removes the hero (and its dust) from the scene. */
  dispose() {
    this.body.remove(this.hero.model);
    this.root.parent?.remove(this.root);
    this.light.parent?.remove(this.light);
    this.sparkles?.dispose();
  }

  /** Snap to the player's state (on spawn) without easing. */
  snap(player) {
    const p = this.grid.toWorld(player.x, player.y);
    this.root.position.set(p.x, HOVER, p.z);
    this.yaw = YAW[player.facing];
    this.bank = 0;
  }

  /**
   * @param player Player logic object
   * @param alpha interpolation factor between the last two logic steps
   * @param dt frame time, seconds
   */
  render(player, alpha, dt) {
    this.time += dt;
    const a = player.prev;
    const b = player.pos;
    const p = this.grid.toWorld(a.x + (b.x - a.x) * alpha, a.y + (b.y - a.y) * alpha);
    this.root.position.x = p.x;
    this.root.position.z = p.z;

    // Turn smoothly towards the heading; bank into the turn.
    const target = YAW[player.facing];
    const diff = angleDelta(this.yaw, target);
    const step = diff * Math.min(1, TURN_SPEED * dt);
    this.yaw += step;
    const bankTarget = THREE.MathUtils.clamp(-diff * 1.2, -MAX_BANK, MAX_BANK);
    this.bank += (bankTarget - this.bank) * Math.min(1, 10 * dt);
    this.root.rotation.y = this.yaw;
    this.body.rotation.z = this.bank;

    // Gentle hover bob.
    this.root.position.y = HOVER + Math.sin(this.time * 3) * 0.05;
    // Blink while invulnerable after losing a life.
    this.body.visible = player.invulnerable > 0 ? Math.floor(this.time * 10) % 2 === 0 : true;

    const turbo = this.power === 'turbo';
    this.hero.update(this.time, dt, { moving: player.moving, turbo });
    if (this.sparkles) {
      const rate = ((player.moving ? 70 : 16) * (turbo ? 1.8 : 1)) / this.hero.trail.length;
      const color = this.hero.trailColor(turbo);
      this.root.updateMatrixWorld();
      if (this.body.visible) {
        for (const o of this.hero.trail) this.sparkles.emit(o.getWorldPosition(this.at), ZERO, rate, dt, color);
      }
      this.sparkles.update(dt, this.time);
    }

    const l = this.hero.light;
    l.anchor.getWorldPosition(this.light.position);
    this.light.color.setHex(l.color);
    this.light.intensity = this.root.visible && this.body.visible ? l.intensity : 0;

    this.launcher.visible = this.power === 'launcher';
    this.magnetRing.visible = this.power === 'magnet';
    if (this.magnetRing.visible) {
      const pulse = 1 + Math.sin(this.time * 6) * 0.12;
      this.magnetRing.scale.setScalar(pulse);
      this.magnetRing.material.opacity = 0.45 + Math.sin(this.time * 6) * 0.25;
    }
  }
}
