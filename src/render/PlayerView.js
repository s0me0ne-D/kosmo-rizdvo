import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { makeAstronaut } from './Astronaut.js';

const { colors } = CONFIG;

// Yaw (rotation around Y) that points the rocket's nose (+Z of the model) along each direction.
const YAW = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };

const HOVER = 0.5; // height above the ground
const MODEL_SCALE = 1.4; // placeholder is drawn a bit larger than a cell for readability
const TURN_SPEED = 14; // how fast the model turns to the new heading
const MAX_BANK = 0.5; // radians of roll while turning

/** Shortest signed angle from a to b. */
function angleDelta(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/**
 * Rocket with a cosmonaut riding it, made of primitives. Reads the Player's state and shows it;
 * never changes game logic.
 */
export class PlayerView {
  constructor(scene, grid) {
    this.grid = grid;
    this.root = new THREE.Group();
    this.root.name = 'player';

    // Inner group carries the bob/bank so the root only holds the position.
    this.body = new THREE.Group();
    this.body.scale.setScalar(MODEL_SCALE);
    this.root.add(this.body);

    const s = grid.cellSize;
    const white = new THREE.MeshStandardMaterial({ color: colors.rocketBody, roughness: 0.4, metalness: 0.2 });
    const red = new THREE.MeshStandardMaterial({ color: colors.rocketAccent, roughness: 0.5 });

    // The rocket lies horizontally, nose towards +Z.
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * s, 0.2 * s, 0.5 * s, 14), white);
    hull.rotation.x = Math.PI / 2;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.17 * s, 0.3 * s, 14), red);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 0.4 * s;
    const window_ = new THREE.Mesh(
      new THREE.SphereGeometry(0.08 * s, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0x7fd3ff, emissive: 0x1a5a8a, roughness: 0.1 }),
    );
    window_.position.set(0, 0.11 * s, 0.2 * s);

    const finGeo = new THREE.BoxGeometry(0.03 * s, 0.22 * s, 0.18 * s);
    // No fin points straight up, so the cosmonaut's back (and the logo) stays in view.
    const fins = [Math.PI / 3, Math.PI, -Math.PI / 3].map((a) => {
      const fin = new THREE.Mesh(finGeo, red);
      const pivot = new THREE.Group();
      fin.position.y = 0.2 * s;
      pivot.add(fin);
      pivot.rotation.z = a;
      pivot.position.z = -0.2 * s;
      return pivot;
    });

    this.flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.12 * s, 0.35 * s, 10),
      new THREE.MeshBasicMaterial({ color: colors.rocketFlame, transparent: true, opacity: 0.9 }),
    );
    this.flame.rotation.x = -Math.PI / 2;
    this.flame.position.z = -0.4 * s;
    this.flameZ = this.flame.position.z;

    // The cosmonaut rides astride, with the team logo on his backpack.
    this.astronaut = makeAstronaut(s);
    this.astronaut.position.z = -0.02 * s;
    this.astronaut.scale.setScalar(1.15);
    this.body.add(hull, nose, window_, ...fins, this.flame, this.astronaut);

    // Magnet power-up: a soft golden ring around the rocket.
    this.magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55 * s, 0.025 * s, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.7 }),
    );
    this.magnetRing.rotation.x = Math.PI / 2;
    this.magnetRing.visible = false;
    this.root.add(this.magnetRing);
    // Launcher power-up: a small striped tube along the right side of the hull.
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
    this.launcher.position.set(0.21 * s, 0.02 * s, 0.04 * s);
    this.launcher.visible = false;
    this.body.add(this.launcher);
    this.power = null; // active power-up type, set by Game
    this.body.traverse((o) => {
      if (o.isMesh && o !== this.flame) o.castShadow = true;
    });

    this.yaw = YAW.up;
    this.bank = 0;
    this.time = 0;
    scene.add(this.root);
  }

  set visible(v) {
    this.root.visible = v;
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

    // Gentle hover bob; flame flickers and grows while moving.
    this.root.position.y = HOVER + Math.sin(this.time * 3) * 0.05;
    // Blink while invulnerable after losing a life.
    this.body.visible = player.invulnerable > 0 ? Math.floor(this.time * 10) % 2 === 0 : true;

    const turbo = this.power === 'turbo';
    const thrust = (player.moving ? 1 : 0.45) * (turbo ? 1.9 : 1);
    this.flame.scale.set(turbo ? 1.3 : 1, thrust * (0.85 + Math.random() * 0.3), turbo ? 1.3 : 1);
    this.flame.position.z = this.flameZ - (turbo ? 0.1 : 0);
    this.flame.material.color.setHex(turbo ? 0x6fd3ff : colors.rocketFlame);

    this.astronaut.userData.animate(this.time, player.moving);
    this.launcher.visible = this.power === 'launcher';
    this.magnetRing.visible = this.power === 'magnet';
    if (this.magnetRing.visible) {
      const pulse = 1 + Math.sin(this.time * 6) * 0.12;
      this.magnetRing.scale.setScalar(pulse);
      this.magnetRing.material.opacity = 0.45 + Math.sin(this.time * 6) * 0.25;
    }
  }
}
