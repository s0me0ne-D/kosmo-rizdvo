import * as THREE from 'three';
import { ITEM } from '../systems/Collectibles.js';
import { giftBoxGeometry, giftRibbonGeometry, ribbonColor } from './GiftModel.js';

const GIFT_COLORS = [0xe8384f, 0xffc94a, 0x4fc3f7, 0xf06292, 0x9b6bff, 0x7ee081];

/** Stable colour for the gift on cell (x, y); the pile under the tree uses the same one. */
export function giftColor(x, y) {
  return GIFT_COLORS[(x * 7 + y * 3) % GIFT_COLORS.length];
}
const CANDY_Y = 0.12; // the cane stands on the snow
const GIFT_Y = 0.2; // the box stands on the snow
const GIFT_SIZE = 0.34;

/** Diagonal red and white stripes that wrap around the cane. */
export function stripeTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#e8384f';
  // One diagonal band per tile; with repeat it becomes a spiral along the tube.
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size * 0.45, 0);
  ctx.lineTo(size, size * 0.55);
  ctx.lineTo(size, size);
  ctx.lineTo(size * 0.55, size);
  ctx.lineTo(0, size * 0.45);
  ctx.closePath();
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(7, 1); // u runs along the cane
  return t;
}

/** Hook arc of the cane: half circle from the top of the stick downwards. */
class HookCurve extends THREE.Curve {
  constructor(top, radius) {
    super();
    this.top = top;
    this.radius = radius;
  }

  getPoint(t, target = new THREE.Vector3()) {
    const a = Math.PI * (1 - t); // from the stick (left) over the top to the right
    return target.set(this.radius + Math.cos(a) * this.radius, this.top + Math.sin(a) * this.radius, 0);
  }
}

/** Candy cane: a straight stick with a hook on top, as one tube. */
export function caneGeometry(s) {
  const height = 0.42 * s;
  const hook = 0.1 * s;
  const path = new THREE.CurvePath();
  path.add(new THREE.LineCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, height, 0)));
  path.add(new HookCurve(height, hook));
  const geo = new THREE.TubeGeometry(path, 40, 0.048 * s, 8, false);
  geo.translate(-hook, 0, 0); // centre the cane over its cell
  return geo;
}

/**
 * Candies as small striped candy canes, gifts as wrapped boxes with a ribbon; all InstancedMesh.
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
    const gifts = this.items.list.filter((i) => i.type === ITEM.GIFT);

    this.candyMesh = new THREE.InstancedMesh(
      caneGeometry(s),
      new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.35 }),
      Math.max(candies.length, 1),
    );
    // Gifts: wrapped boxes and their ribbons, two instanced meshes sharing matrices.
    this.giftMesh = new THREE.InstancedMesh(
      giftBoxGeometry(GIFT_SIZE * s),
      new THREE.MeshStandardMaterial({ roughness: 0.5, emissive: 0x1a1a1a }),
      Math.max(gifts.length, 1),
    );
    this.ribbonMesh = new THREE.InstancedMesh(
      giftRibbonGeometry(GIFT_SIZE * s),
      new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.2 }),
      Math.max(gifts.length, 1),
    );
    gifts.forEach((b, i) => {
      const color = giftColor(b.x, b.y);
      this.giftMesh.setColorAt(i, new THREE.Color(color));
      this.ribbonMesh.setColorAt(i, new THREE.Color(ribbonColor(color)));
    });
    this.candyMesh.count = candies.length;
    this.giftMesh.count = this.ribbonMesh.count = gifts.length;
    for (const mesh of [this.candyMesh, this.giftMesh, this.ribbonMesh]) {
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this.candies = candies;
    this.gifts = gifts;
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
      // Magnet: the item flies towards the rocket (pull 0 → 1).
      const to = item.pull > 0 && !item.taken ? this.magnetTarget?.() : null;
      if (to) {
        const t = item.pull * item.pull;
        this.v.set(p.x + (to.x - p.x) * t, this.v.y + (to.y - this.v.y) * t, p.z + (to.z - p.z) * t);
      }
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
    this.#place(this.candyMesh, this.candies, CANDY_Y, 0, dt);
    this.#place(this.giftMesh, this.gifts, GIFT_Y, 0, dt);
    this.ribbonMesh.instanceMatrix.copy(this.giftMesh.instanceMatrix);
    this.ribbonMesh.instanceMatrix.needsUpdate = true;
  }
}
