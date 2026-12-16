import * as THREE from 'three';
import { giftColor } from './CollectiblesView.js';
import { giftMesh } from './GiftModel.js';
import { ITEM } from '../systems/Collectibles.js';
import { starShape } from './StarView.js';

const FLIGHT_TIME = 0.75; // seconds for a gift to fly to the tree
const ARC_HEIGHT = 2.2; // how high the flight arc goes
const PILE_SIZE = 0.2; // gift size in the pile under the tree
const FIELD_SIZE = 0.34; // gift size on the field (CollectiblesView)
const PER_RING = 7; // gifts per layer of the pile
const LIGHT_COLORS = [0xe8384f, 0xffc94a, 0x4fc3f7, 0xf06292, 0x7ee081];

/**
 * Shows round progress at the Christmas tree: every collected gift flies to
 * the tree in an arc and lands in a pile under it; the tree, its little
 * lights and the star glow brighter as the pile grows.
 * Listens to 'collect'; never changes game logic.
 */
export class TreeView {
  constructor(scene, grid, level, bus) {
    this.scene = scene;
    this.grid = grid;
    this.tree = level.getObjectByName('tree');
    this.cone = this.tree?.children.find((c) => c.geometry?.type === 'ConeGeometry');
    this.flights = [];
    this.pile = new THREE.Group(); // the gift pile
    this.tree?.add(this.pile);

    // Little round lights on the branches; they light up with progress.
    this.lights = [];
    for (let i = 0; i < 26; i++) {
      const color = LIGHT_COLORS[i % LIGHT_COLORS.length];
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.04, 10, 8),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4, roughness: 0.3 }),
      );
      bulb.position.copy(this.#onCone(i, 26));
      this.lights.push(bulb);
      this.tree?.add(bulb);
    }

    // Warm light and a star on top that grow with progress.
    this.light = new THREE.PointLight(0xffc94a, 0, 4, 1.5);
    this.light.position.set(0, 1.2, 0);
    const starGeo = new THREE.ExtrudeGeometry(starShape(0.16, 0.07), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 1 });
    starGeo.center();
    this.star = new THREE.Mesh(
      starGeo,
      new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffb300, emissiveIntensity: 1 }),
    );
    this.star.position.y = 1.95;
    this.tree?.add(this.light, this.star);
    if (this.cone) {
      this.cone.material.emissive = new THREE.Color(0x1f8a5b);
      this.cone.material.emissiveIntensity = 0;
    }

    const subs = [
      bus.on('collect', (item) => {
        if (item.type === ITEM.GIFT) this.launch(item);
      }),
      // Svarliuk takes a gift off the tree, or drops it back after a hit.
      bus.on('bossSteal', (item) => this.remove(item)),
      bus.on('bossReturn', ({ item, x, y }) => this.launch(item, { x, y })),
    ];
    this.unsub = () => subs.forEach((off) => off());
    this.time = 0;
  }

  /** Clear the pile for a new round; total = number of gifts on the map. */
  reset(total) {
    this.total = Math.max(total, 1);
    this.delivered = 0;
    for (const f of this.flights) this.scene.remove(f.mesh);
    this.flights = [];
    this.pile.clear();
    this.#applyGlow();
  }

  dispose() {
    this.unsub();
  }

  /** Spot number i of n on the cone surface (local to the tree). */
  #onCone(i, n) {
    const h = 0.45 + ((i + 0.5) / n) * 1.15; // from the lower branches up
    // Follow the outline of the branch tiers (see LevelBuilder).
    const r = Math.max(0.6 * (1 - (h - 0.2) / 1.6), 0.05);
    const a = i * 2.39996; // golden angle spreads them evenly
    return new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r);
  }

  /** Spot number i in the gift pile around the trunk (local to the tree). */
  #slot(i) {
    const layer = Math.floor(i / PER_RING);
    const k = i % PER_RING;
    const a = (k / PER_RING) * Math.PI * 2 + layer * 0.45;
    const r = 0.3 - layer * 0.05;
    return new THREE.Vector3(Math.cos(a) * r, PILE_SIZE * 0.42 + layer * PILE_SIZE * 0.85, Math.sin(a) * r);
  }

  /** Lowest slot not used by a piled or flying gift. */
  #freeSlot() {
    const used = new Set([...this.pile.children, ...this.flights.map((f) => f.mesh)].map((m) => m.userData.slot));
    let i = 0;
    while (used.has(i)) i++;
    return i;
  }

  /** Fly a gift to the tree from its cell (or from `fromCell`). */
  launch(item, fromCell = item) {
    if (!this.tree) return;
    const from = this.grid.toWorld(fromCell.x, fromCell.y);
    const color = giftColor(item.home.x, item.home.y);
    const mesh = giftMesh(color, PILE_SIZE);
    mesh.rotation.y = Math.random() * Math.PI;
    mesh.scale.setScalar(FIELD_SIZE / PILE_SIZE);
    const slotIndex = this.#freeSlot();
    mesh.userData = { slot: slotIndex, item: item.index };
    const slot = this.#slot(slotIndex);
    const to = slot.clone().add(this.tree.position);
    mesh.position.set(from.x, 0.2, from.z);
    this.scene.add(mesh);
    this.flights.push({ mesh, from: mesh.position.clone(), to, slot, t: 0 });
  }

  /** Take the gift of `item` from the pile (stolen by the boss). */
  remove(item) {
    const flight = this.flights.findIndex((f) => f.mesh.userData.item === item.index);
    if (flight >= 0) {
      this.scene.remove(this.flights[flight].mesh);
      this.flights.splice(flight, 1);
      return;
    }
    const mesh = this.pile.children.find((m) => m.userData.item === item.index);
    if (!mesh) return;
    this.pile.remove(mesh);
    this.delivered--;
    this.#applyGlow();
  }

  #land(f) {
    this.scene.remove(f.mesh);
    f.mesh.position.copy(f.slot);
    f.mesh.scale.setScalar(1);
    this.pile.add(f.mesh);
    this.delivered++;
    this.#applyGlow();
  }

  #applyGlow() {
    const p = this.progress;
    this.light.intensity = 1.5 + p * 5;
    if (this.cone) this.cone.material.emissiveIntensity = p * 0.6;
    this.star.material.emissiveIntensity = 1 + p * 2;
    for (const b of this.lights) b.material.emissiveIntensity = 0.4 + p * 1.6;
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
      f.mesh.scale.setScalar(FIELD_SIZE / PILE_SIZE + (1 - FIELD_SIZE / PILE_SIZE) * e);
      if (t >= 1) {
        this.flights.splice(i, 1);
        this.#land(f);
      }
    }
    this.star.rotation.y += dt * 1.5;
    // Gentle twinkle once the tree is lit.
    this.light.intensity = this.progress * (6 + Math.sin(this.time * 4) * 0.8);
    // The branch lights twinkle one after another once they are on.
    this.lights.forEach((b, i) => {
      b.material.emissiveIntensity = 0.4 + Math.sin(this.time * 2 + i * 1.7) * 0.15 + this.progress * (1.3 + Math.sin(this.time * 3 + i * 1.7) * 0.5);
    });
  }
}
