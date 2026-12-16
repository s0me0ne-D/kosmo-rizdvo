import * as THREE from 'three';
import { caneGeometry, stripeTexture } from './CollectiblesView.js';

const YAW = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
const HEIGHT = 0.5; // flight height above the snow
const SPARKS = 160; // trail particle pool
const SPARK_LIFE = 0.45; // seconds

/**
 * Candy-cane rockets with a sparkly trail. Display only: a pool of meshes
 * follows the logic projectiles, and sparks are recycled from a fixed pool.
 */
export class ProjectilesView {
  constructor(scene, grid) {
    this.scene = scene;
    this.grid = grid;
    this.group = new THREE.Group();
    scene.add(this.group);
    const s = grid.cellSize;
    const geo = caneGeometry(s);
    geo.rotateZ(-Math.PI / 2); // lie down: the stick points forward (+z after the yaw below)
    geo.rotateY(-Math.PI / 2);
    geo.center();
    this.caneGeo = geo;
    this.caneMat = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.35, emissive: 0x331111 });
    this.meshes = [];

    // Trail sparks: one Points object, positions/ages in typed arrays.
    this.sparkPos = new Float32Array(SPARKS * 3);
    this.sparkAge = new Float32Array(SPARKS).fill(SPARK_LIFE);
    this.sparkVel = new Float32Array(SPARKS * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparks = new THREE.Points(
      sg,
      new THREE.PointsMaterial({ color: 0xffe08a, size: 0.09 * s, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.sparks.frustumCulled = false;
    this.group.add(this.sparks);
    this.nextSpark = 0;
    this.time = 0;
  }

  set visible(v) {
    this.group.visible = v;
  }

  dispose() {
    this.scene.remove(this.group);
  }

  #emit(x, z) {
    const i = this.nextSpark;
    this.nextSpark = (i + 1) % SPARKS;
    this.sparkAge[i] = 0;
    this.sparkPos.set([x + (Math.random() - 0.5) * 0.1, HEIGHT + (Math.random() - 0.5) * 0.1, z + (Math.random() - 0.5) * 0.1], i * 3);
    this.sparkVel.set([(Math.random() - 0.5) * 0.6, Math.random() * 0.5, (Math.random() - 0.5) * 0.6], i * 3);
  }

  /** @param projectiles live Projectile list */
  render(projectiles, alpha, dt) {
    this.time += dt;
    while (this.meshes.length < projectiles.length) {
      const m = new THREE.Mesh(this.caneGeo, this.caneMat);
      m.castShadow = true;
      this.group.add(m);
      this.meshes.push(m);
    }
    this.meshes.forEach((m, i) => {
      const p = projectiles[i];
      m.visible = !!p;
      if (!p) return;
      const x = p.prev.x + (p.x - p.prev.x) * alpha;
      const y = p.prev.y + (p.y - p.prev.y) * alpha;
      const w = this.grid.toWorld(x, y);
      m.position.set(w.x, HEIGHT, w.z);
      m.rotation.set(0, YAW[p.dir], 0);
      m.rotateZ(this.time * 14); // spin around its flight axis
      for (let k = 0; k < 3; k++) this.#emit(w.x, w.z);
    });

    for (let i = 0; i < SPARKS; i++) {
      if (this.sparkAge[i] >= SPARK_LIFE) {
        this.sparkPos[i * 3 + 1] = -100; // hidden below the board
        continue;
      }
      this.sparkAge[i] += dt;
      for (let a = 0; a < 3; a++) this.sparkPos[i * 3 + a] += this.sparkVel[i * 3 + a] * dt;
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
  }
}
