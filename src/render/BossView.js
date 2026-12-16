import * as THREE from 'three';
import { giftColor } from './CollectiblesView.js';
import { FRIGHT_FUR } from './EnemyView.js';
import { giftMesh, ribbonColor } from './GiftModel.js';

const YAW = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
const LIME = 0x9be22d;
const AMBER = 0xffa31a;
const JUMP_TIME = 0.9; // seconds of the jump out of the nest

function angleDelta(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

/** Red and green stripes for the scarf. */
function scarfTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#1f8a5b' : '#e8384f';
    ctx.fillRect(i * 8, 0, 8, 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

/**
 * Placeholder Svarliuk: a big furry lime ball with two amber eyes, a striped
 * scarf and a sack on his back (a stolen gift peeks out of it).
 * No Santa hat. A health bar floats above his head. Display only.
 */
export class BossView {
  constructor(scene, grid, boss, camera) {
    this.scene = scene;
    this.grid = grid;
    this.boss = boss;
    this.camera = camera;
    this.root = new THREE.Group();
    this.root.name = 'svarliuk';
    this.body = new THREE.Group();
    this.root.add(this.body);
    const s = grid.cellSize;
    const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });

    const fur = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 * s, 2), mat(LIME, { flatShading: true }));
    const tufts = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45 * s, 0), mat(0x7cc21f, { flatShading: true }));
    tufts.rotation.set(0.3, 0.5, 0.1);
    this.furMat = fur.material;
    this.tuftMat = tufts.material;

    const eyes = new THREE.Group();
    for (const side of [-1, 1]) {
      const white = new THREE.Mesh(new THREE.SphereGeometry(0.12 * s, 16, 12), mat(AMBER, { emissive: AMBER, emissiveIntensity: 0.35, roughness: 0.3 }));
      white.position.set(side * 0.14 * s, 0.12 * s, 0.34 * s);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 12, 8), mat(0x111111));
      pupil.position.set(side * 0.14 * s, 0.12 * s, 0.45 * s);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16 * s, 0.035 * s, 0.04 * s), mat(0x4f7a12));
      brow.position.set(side * 0.14 * s, 0.26 * s, 0.4 * s);
      brow.rotation.z = side * -0.35; // a sly frown
      eyes.add(white, pupil, brow);
    }
    const grin = new THREE.Mesh(new THREE.TorusGeometry(0.13 * s, 0.025 * s, 6, 16, Math.PI), mat(0x3a1d0c));
    grin.position.set(0, -0.04 * s, 0.4 * s);
    grin.rotation.z = Math.PI;

    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.36 * s, 0.07 * s, 8, 24),
      new THREE.MeshStandardMaterial({ map: scarfTexture(), roughness: 0.9 }),
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = -0.2 * s;

    // Sack on the back; grows a bit and shows the gift while carrying one.
    this.sack = new THREE.Group();
    const sackBody = new THREE.Mesh(new THREE.SphereGeometry(0.22 * s, 14, 10), mat(0x8a5a2b));
    sackBody.scale.set(1, 1.15, 0.9);
    const knot = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.08 * s, 0.1 * s, 8), mat(0x6b4220));
    knot.position.y = 0.26 * s;
    this.loot = giftMesh(0xffffff, 0.2 * s);
    this.loot.position.y = 0.32 * s;
    this.loot.rotation.set(0.3, 0.4, 0.2);
    this.sack.add(sackBody, knot, this.loot);
    this.sack.position.set(0, 0.05 * s, -0.42 * s);

    this.body.add(fur, tufts, eyes, grin, scarf, this.sack);
    this.body.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });

    // Stun stars circling over his head.
    this.stars = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.07 * s), mat(0xffd76a, { emissive: 0xffb300, emissiveIntensity: 0.8 }));
      const a = (i / 3) * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.3 * s, 0, Math.sin(a) * 0.3 * s);
      this.stars.add(st);
    }
    this.stars.position.y = 1.05 * s;
    this.root.add(this.stars);

    // Health bar: always faces the camera.
    this.bar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.84 * s, 0.14 * s), new THREE.MeshBasicMaterial({ color: 0x0a1030, depthTest: false, transparent: true, opacity: 0.8 }));
    this.fill = new THREE.Mesh(new THREE.PlaneGeometry(0.76 * s, 0.09 * s), new THREE.MeshBasicMaterial({ color: 0xe8384f, depthTest: false }));
    this.fill.geometry.translate(0.38 * s, 0, 0); // scale from the left edge
    this.fill.position.x = -0.38 * s;
    bg.renderOrder = 20;
    this.fill.renderOrder = 21;
    this.bar.add(bg, this.fill);
    this.bar.position.y = 1.25 * s;
    this.root.add(this.bar);

    this.yaw = 0;
    this.time = 0;
    this.jump = 0;
    this.root.visible = false;
    scene.add(this.root);
  }

  /** Called on bossSpawn: the jump out of the nest. */
  spawn() {
    this.jump = JUMP_TIME;
  }

  snap() {
    const p = this.grid.toWorld(this.boss.x, this.boss.y);
    this.root.position.set(p.x, 0, p.z);
    this.yaw = YAW[this.boss.facing];
  }

  set visible(v) {
    this.shown = v;
  }

  dispose() {
    this.scene.remove(this.root);
  }

  render(alpha, dt) {
    const b = this.boss;
    this.root.visible = this.shown !== false && !b.inNest && !b.defeated;
    if (!this.root.visible) return;
    this.time += dt;
    const a = b.prev;
    const c = b.pos;
    const p = this.grid.toWorld(a.x + (c.x - a.x) * alpha, a.y + (c.y - a.y) * alpha);
    this.root.position.x = p.x;
    this.root.position.z = p.z;
    this.yaw += angleDelta(this.yaw, YAW[b.facing]) * Math.min(1, 10 * dt);
    this.body.rotation.y = this.yaw;

    // Jump out of the nest, then heavy stomping hops (faster while dashing).
    let y = 0.45;
    let scale = 1;
    if (this.jump > 0) {
      this.jump = Math.max(0, this.jump - dt);
      const t = 1 - this.jump / JUMP_TIME;
      y += Math.sin(Math.PI * t) * 1.6;
      scale = 0.4 + 0.6 * Math.min(1, t * 1.5);
    } else if (b.moving && b.stun <= 0) {
      const rate = b.dashing ? 14 : 7;
      y += Math.abs(Math.sin(this.time * rate)) * 0.12;
    }
    this.body.rotation.z = b.stun > 0 ? Math.sin(this.time * 20) * 0.12 : 0; // dizzy wobble
    this.body.position.y = y;
    this.body.rotation.x = b.dashing ? 0.25 : 0;
    this.body.scale.setScalar(scale);

    this.sack.scale.setScalar(b.carrying ? 1.25 : 1);
    this.loot.visible = !!b.carrying;
    if (b.carrying) {
      const col = giftColor(b.carrying.home.x, b.carrying.home.y);
      this.loot.children[0].material.color.setHex(col);
      this.loot.children[1].material.color.setHex(ribbonColor(col));
    }

    // Festive spirit: he turns blue too.
    const flash = b.frightened && b.frightEnding && Math.floor(this.time * 8) % 2 === 0;
    this.furMat.color.setHex(b.frightened ? (flash ? 0xf3f1ea : FRIGHT_FUR) : LIME);
    this.tuftMat.color.setHex(b.frightened ? (flash ? 0xf3f1ea : 0x2a4fd0) : 0x7cc21f);

    this.stars.visible = b.stun > 0;
    this.stars.rotation.y += dt * 6;

    this.fill.scale.x = Math.max(0.001, b.health / b.maxHealth);
    this.bar.quaternion.copy(this.camera.quaternion);
  }
}
