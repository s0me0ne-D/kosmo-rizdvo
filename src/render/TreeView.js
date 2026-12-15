import * as THREE from 'three';
import { baubleColor } from './CollectiblesView.js';
import { ITEM } from '../systems/Collectibles.js';

const FLIGHT_TIME = 0.75; // seconds for a bauble to fly to the tree
const ARC_HEIGHT = 2.2; // how high the flight arc goes
const ORNAMENT_R = 0.075;

/**
 * Shows round progress on the Christmas tree: every collected bauble flies to
 * the tree in an arc and hangs there; the tree glows brighter as it fills up.
 * Listens to 'collect'; never changes game logic.
 */
export class TreeView {
  constructor(scene, grid, level, bus) {
    this.scene = scene;
    this.grid = grid;
    this.tree = level.getObjectByName('tree');
    this.cone = this.tree?.children.find((c) => c.geometry?.type === 'ConeGeometry');
    this.flights = [];
    this.ornaments = new THREE.Group();
    this.tree?.add(this.ornaments);

    // Warm light and a star on top that grow with progress.
    this.light = new THREE.PointLight(0xffc94a, 0, 4, 1.5);
    this.light.position.set(0, 1.2, 0);
    this.star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12),
      new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffb300, emissiveIntensity: 0.1 }),
    );
    this.star.position.y = 1.9;
    this.tree?.add(this.light, this.star);
    if (this.cone) {
      this.cone.material.emissive = new THREE.Color(0x1f8a5b);
      this.cone.material.emissiveIntensity = 0;
    }

    this.geo = new THREE.SphereGeometry(ORNAMENT_R, 12, 8);
    const subs = [
      bus.on('collect', (item) => {
        if (item.type === ITEM.BAUBLE) this.launch(item);
      }),
      // Svarliuk takes a bauble off the tree, or drops it back after a hit.
      bus.on('bossSteal', (item) => this.remove(item)),
      bus.on('bossReturn', ({ item, x, y }) => this.launch(item, { x, y })),
    ];
    this.unsub = () => subs.forEach((off) => off());
    this.time = 0;
  }

  /** Clear ornaments for a new round; total = number of baubles on the map. */
  reset(total) {
    this.total = Math.max(total, 1);
    this.delivered = 0;
    for (const f of this.flights) this.scene.remove(f.mesh);
    this.flights = [];
    this.ornaments.clear();
    this.#applyGlow();
  }

  dispose() {
    this.unsub();
  }

  /** Ornament spot number i on the cone surface (local to the tree). */
  #slot(i) {
    const n = this.total;
    const h = 0.45 + ((i + 0.5) / n) * 1.15; // from the lower branches up
    const coneBase = 0.3;
    const coneH = 1.5;
    const r = 0.45 * (1 - (h - coneBase) / coneH) + 0.03;
    const a = i * 2.39996; // golden angle spreads them evenly
    return new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r);
  }

  /** Lowest slot not used by a hanging or flying ornament. */
  #freeSlot() {
    const used = new Set([...this.ornaments.children, ...this.flights.map((f) => f.mesh)].map((m) => m.userData.slot));
    let i = 0;
    while (used.has(i)) i++;
    return i;
  }

  /** Fly a bauble to the tree from its cell (or from `fromCell`). */
  launch(item, fromCell = item) {
    if (!this.tree) return;
    const from = this.grid.toWorld(fromCell.x, fromCell.y);
    const color = baubleColor(item.home.x, item.home.y);
    const mesh = new THREE.Mesh(
      this.geo,
      new THREE.MeshStandardMaterial({ color, roughness: 0.2, emissive: color, emissiveIntensity: 0.4 }),
    );
    mesh.scale.setScalar(2.5);
    const slotIndex = this.#freeSlot();
    mesh.userData = { slot: slotIndex, item: item.index };
    const slot = this.#slot(slotIndex);
    const to = slot.clone().add(this.tree.position);
    mesh.position.set(from.x, 0.35, from.z);
    this.scene.add(mesh);
    this.flights.push({ mesh, from: mesh.position.clone(), to, slot, t: 0 });
  }

  /** Take the ornament of `item` off the tree (stolen by the boss). */
  remove(item) {
    const flight = this.flights.findIndex((f) => f.mesh.userData.item === item.index);
    if (flight >= 0) {
      this.scene.remove(this.flights[flight].mesh);
      this.flights.splice(flight, 1);
      return;
    }
    const mesh = this.ornaments.children.find((m) => m.userData.item === item.index);
    if (!mesh) return;
    this.ornaments.remove(mesh);
    this.delivered--;
    this.#applyGlow();
  }

  #land(f) {
    this.scene.remove(f.mesh);
    f.mesh.position.copy(f.slot);
    f.mesh.scale.setScalar(1);
    f.mesh.material.emissiveIntensity = 0.6;
    this.ornaments.add(f.mesh);
    this.delivered++;
    this.#applyGlow();
  }

  #applyGlow() {
    const p = this.progress;
    this.light.intensity = p * 6;
    if (this.cone) this.cone.material.emissiveIntensity = p * 0.6;
    this.star.material.emissiveIntensity = 0.1 + p * 2.5;
  }

  get progress() {
    return this.delivered / this.total;
  }

  render(dt) {
    this.time += dt;
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.t = Math.min(1, f.t + dt / FLIGHT_TIME);
      const t = f.t;
      const e = t * t * (3 - 2 * t); // ease in-out
      f.mesh.position.lerpVectors(f.from, f.to, e);
      f.mesh.position.y += Math.sin(Math.PI * t) * ARC_HEIGHT;
      f.mesh.scale.setScalar(2.5 - 1.5 * e);
      if (t >= 1) {
        this.flights.splice(i, 1);
        this.#land(f);
      }
    }
    this.star.rotation.y += dt * 1.5;
    // Gentle twinkle once the tree is lit.
    this.light.intensity = this.progress * (6 + Math.sin(this.time * 4) * 0.8);
  }
}
