import * as THREE from 'three';
import { CONFIG } from '../config.js';

const { colors } = CONFIG;
const YAW = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
// Koliuchky are drawn smaller than a cell so the maze reads clearly (Denis, 2026-12-15).
const SPIKES = 0x2e8a3a;
export const FRIGHT_FUR = 0x3b6bff;
const FRIGHT_SPIKES = 0x2a4fd0;
const FRIGHT_FLASH = 0xf3f1ea;
const MODEL_SCALE = 0.72;
const NEST_SCALE = 0.65; // relative to MODEL_SCALE
export const SCARF = { chaser: colors.scarfChaser, ambusher: colors.scarfAmbusher, wanderer: colors.scarfWanderer };

function angleDelta(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/**
 * Placeholder Koliuchka: a spiky green fluff ball with one big eye and a
 * scarf in its type's colour. Bounces while it moves. Display only.
 */
export class EnemyView {
  constructor(scene, grid, enemy) {
    this.grid = grid;
    this.enemy = enemy;
    this.root = new THREE.Group();
    this.root.name = 'koliuchka';
    this.body = new THREE.Group();
    this.root.add(this.body);
    const s = grid.cellSize;

    const fur = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.3 * s, 1),
      new THREE.MeshStandardMaterial({ color: colors.koliuchka, roughness: 0.9, flatShading: true }),
    );
    // Little spikes: a second, smaller-detail shell slightly rotated.
    const spikes = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.33 * s, 0),
      new THREE.MeshStandardMaterial({ color: SPIKES, roughness: 1, flatShading: true }),
    );
    spikes.rotation.set(0.4, 0.7, 0.2);
    this.furMat = fur.material;
    this.spikeMat = spikes.material;

    const eyeWhite = new THREE.Mesh(
      new THREE.SphereGeometry(0.12 * s, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
    );
    eyeWhite.position.set(0, 0.08 * s, 0.25 * s);
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.055 * s, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0x111111 }),
    );
    pupil.position.set(0, 0.08 * s, 0.355 * s);

    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.24 * s, 0.06 * s, 8, 20),
      new THREE.MeshStandardMaterial({ color: SCARF[enemy.type] ?? colors.scarfChaser, roughness: 0.8 }),
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = -0.14 * s;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.2 * s, 0.03 * s), scarf.material);
    tail.position.set(0.12 * s, -0.24 * s, -0.2 * s);
    tail.rotation.z = 0.3;

    this.body.add(fur, spikes, eyeWhite, pupil, scarf, tail);
    this.body.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });

    // Stun stars after a launcher hit.
    this.stars = new THREE.Group();
    const starMat = new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffb300, emissiveIntensity: 0.8 });
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.07 * s), starMat);
      const a = (i / 3) * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.25 * s, 0, Math.sin(a) * 0.25 * s);
      this.stars.add(st);
    }
    this.stars.position.y = 0.8 * s;
    this.stars.visible = false;
    this.root.add(this.stars);
    this.yaw = 0;
    this.nestOffset = null;
    this.time = Math.random() * 10;
    this.snap();
    scene.add(this.root);
  }

  snap() {
    const p = this.grid.toWorld(this.enemy.x, this.enemy.y);
    this.root.position.set(p.x, 0, p.z);
    this.yaw = YAW[this.enemy.facing];
  }

  set visible(v) {
    this.root.visible = v;
  }

  dispose(scene) {
    scene.remove(this.root);
  }

  render(alpha, dt) {
    const e = this.enemy;
    this.time += dt;
    const a = e.prev;
    const b = e.pos;
    const p = this.grid.toWorld(a.x + (b.x - a.x) * alpha, a.y + (b.y - a.y) * alpha);
    // In the nest: smaller, lined up along the row (nestOffset set by Game).
    const inNest = this.nestOffset != null;
    const s = this.grid.cellSize;
    this.root.position.x = p.x + (inNest ? this.nestOffset.x * s : 0);
    this.root.position.z = p.z + (inNest ? this.nestOffset.z * s : 0);
    this.root.scale.setScalar(MODEL_SCALE * (inNest ? NEST_SCALE : 1));
    this.yaw += angleDelta(this.yaw, YAW[e.facing]) * Math.min(1, 12 * dt);
    this.root.rotation.y = this.yaw;

    // Hop while moving, idle wobble in the nest.
    const hop = e.moving ? Math.abs(Math.sin(this.time * 9)) * 0.18 : Math.abs(Math.sin(this.time * 3)) * 0.05;
    this.body.position.y = 0.33 + hop;
    const squash = e.moving ? 1 - Math.abs(Math.cos(this.time * 9)) * 0.08 : 1;
    this.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));

    // Festive spirit: blue and trembling; blinks white when it is about to end.
    const scared = e.frightened;
    const flash = scared && e.frightEnding && Math.floor(this.time * 8) % 2 === 0;
    this.furMat.color.setHex(scared ? (flash ? FRIGHT_FLASH : FRIGHT_FUR) : colors.koliuchka);
    this.spikeMat.color.setHex(scared ? (flash ? FRIGHT_FLASH : FRIGHT_SPIKES) : SPIKES);
    this.body.position.x = scared ? Math.sin(this.time * 60) * 0.03 : 0;

    // Stunned: dizzy wobble and circling stars.
    this.stars.visible = e.stun > 0;
    this.stars.rotation.y += dt * 6;
    this.body.rotation.z = e.stun > 0 ? Math.sin(this.time * 18) * 0.2 : 0;
  }
}
