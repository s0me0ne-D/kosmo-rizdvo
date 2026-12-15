import * as THREE from 'three';
import { ITEM } from '../systems/Collectibles.js';

const BAUBLE_COLORS = [0xe8384f, 0xffc94a, 0x4fc3f7, 0xf06292, 0x9b6bff, 0x7ee081];
const CANDY_Y = 0.3;
const BAUBLE_Y = 0.35;

/** Red and white stripes for the candy ring. */
function stripeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : '#e8384f';
    ctx.fillRect(i * 8, 0, 8, 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

/**
 * Candies as small striped rings, baubles as shiny spheres; both InstancedMesh.
 * Collected items are hidden by scaling their instance to zero.
 */
export class CollectiblesView {
  constructor(scene, grid, collectibles) {
    this.grid = grid;
    this.items = collectibles;
    this.group = new THREE.Group();
    this.group.name = 'collectibles';
    scene.add(this.group);
    this.time = 0;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.v = new THREE.Vector3();
    this.sc = new THREE.Vector3();
    this.build();
  }

  build() {
    this.group.clear();
    const s = this.grid.cellSize;
    const candies = this.items.list.filter((i) => i.type === ITEM.CANDY);
    const baubles = this.items.list.filter((i) => i.type === ITEM.BAUBLE);

    this.candyMesh = new THREE.InstancedMesh(
      new THREE.TorusGeometry(0.11 * s, 0.05 * s, 8, 16),
      new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.35 }),
      Math.max(candies.length, 1),
    );
    this.baubleMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.2 * s, 18, 12),
      new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.05, emissive: 0x222222 }),
      Math.max(baubles.length, 1),
    );
    baubles.forEach((b, i) => {
      this.baubleMesh.setColorAt(i, new THREE.Color(BAUBLE_COLORS[(b.x * 7 + b.y * 3) % BAUBLE_COLORS.length]));
    });
    this.candyMesh.count = candies.length;
    this.baubleMesh.count = baubles.length;
    for (const mesh of [this.candyMesh, this.baubleMesh]) {
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this.candies = candies;
    this.baubles = baubles;
    this.render(0);
  }

  set visible(v) {
    this.group.visible = v;
  }

  #place(mesh, list, y, spinX, dt) {
    list.forEach((item, i) => {
      const p = this.grid.toWorld(item.x, item.y);
      const phase = item.x * 0.7 + item.y * 1.3;
      this.v.set(p.x, y + Math.sin(this.time * 2 + phase) * 0.04, p.z);
      this.e.set(spinX, this.time * 1.2 + phase, 0);
      this.q.setFromEuler(this.e);
      this.sc.setScalar(item.taken ? 0 : 1);
      this.m.compose(this.v, this.q, this.sc);
      mesh.setMatrixAt(i, this.m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  render(dt) {
    this.time += dt;
    this.#place(this.candyMesh, this.candies, CANDY_Y, Math.PI / 2.5, dt);
    this.#place(this.baubleMesh, this.baubles, BAUBLE_Y, 0, dt);
  }
}
