import * as THREE from 'three';
import { giftColor } from './CollectiblesView.js';
import { giftMesh, ribbonColor } from './GiftModel.js';
import { furShells, setFurColors } from './Fur.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const YAW = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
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

function canvasTexture(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  return t;
}

/** Knitted beanie: green and white stripes with knit stitches. */
const beanieTexture = () =>
  canvasTexture(64, 64, (ctx, w, h) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#f4efe4' : '#1f7a4a';
      ctx.fillRect(0, i * 8, w, 8);
    }
    // Little "V" stitches.
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 4) {
      for (let x = 0; x < w; x += 4) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 2, y + 3);
        ctx.lineTo(x + 4, y);
        ctx.stroke();
      }
    }
  }, [6, 1]);

/** Hat band: red with a white zigzag ornament and dots. */
const bandTexture = () =>
  canvasTexture(128, 32, (ctx, w, h) => {
    ctx.fillStyle = '#c8202e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f4efe4';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) ctx.lineTo(x, x % 32 ? 8 : 24);
    ctx.stroke();
    ctx.fillStyle = '#ffc94a';
    for (let x = 8; x < w; x += 16) ctx.fillRect(x - 2, (x + 8) % 32 ? 24 : 6, 4, 4);
  }, [4, 1]);

/** Quilted puffer jacket: cranberry with darker stitched bands. */
const jacketTexture = () =>
  canvasTexture(32, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, 16);
    g.addColorStop(0, '#a3172a');
    g.addColorStop(0.5, '#d42a3c');
    g.addColorStop(1, '#a3172a');
    ctx.fillStyle = g;
    for (let y = 0; y < h; y += 16) {
      ctx.save();
      ctx.translate(0, y);
      ctx.fillRect(0, 0, w, 16);
      ctx.restore();
    }
  }, [1, 1]);

const FUR_ROOT = 0x7cbf1a;
const FUR_TIP = 0xe4ff7a;
const FRIGHT_ROOT = 0x2a4fd0;
const FRIGHT_TIP = 0x9fb8ff;
const FLASH_ROOT = 0xd8d6cf;
const FLASH_TIP = 0xffffff;

/**
 * Svarliuk: a furry lime creature with amber eyes and a sly grin, in a
 * knitted green-and-white beanie with a pompom, a cranberry puffer jacket with
 * a white fluffy trim, a striped scarf and red Christmas boots. He runs on
 * his legs (no hovering) and carries a sack on his back (a stolen gift peeks
 * out of it). A health bar floats above his head. Display only.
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
    this.furs = []; // shell fur groups, recoloured when he turns blue
    this.furCores = []; // solid materials under the fur
    const furry = (geo, length, repeat) => {
      const core = mat(FUR_ROOT, { emissive: FUR_ROOT, emissiveIntensity: 0.12, roughness: 1 });
      const mesh = new THREE.Mesh(geo, core);
      const fur = furShells(geo, { layers: 12, length, root: FUR_ROOT, tip: FUR_TIP, repeat, droop: 0.4 });
      mesh.add(fur);
      this.furs.push(fur);
      this.furCores.push(core);
      return mesh;
    };
    const white = mat(0xf2f2ee, { roughness: 1 });
    const whiteFur = (geo, length, repeat) => {
      const mesh = new THREE.Mesh(geo, white);
      mesh.add(furShells(geo, { layers: 8, length, root: 0xdcdcd6, tip: 0xffffff, repeat, droop: 0 }));
      return mesh;
    };
    const red = mat(0xc8202e, { roughness: 0.55 });

    // Legs: furry, in red boots with white cuffs; they swing from the hips.
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.1 * s, 0.34 * s, 0);
      const thigh = furry(new THREE.CylinderGeometry(0.06 * s, 0.055 * s, 0.16 * s, 10, 4), 0.03 * s, [2, 3]);
      thigh.position.y = -0.08 * s;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * s, 0.072 * s, 0.13 * s, 12), red);
      shaft.position.y = -0.23 * s;
      const toe = new THREE.Mesh(new RoundedBoxGeometry(0.13 * s, 0.08 * s, 0.2 * s, 3, 0.035 * s), red);
      toe.position.set(0, -0.29 * s, 0.04 * s);
      const sole = new THREE.Mesh(new RoundedBoxGeometry(0.14 * s, 0.025 * s, 0.21 * s, 2, 0.01 * s), mat(0x1d1a1a));
      sole.position.set(0, -0.33 * s, 0.04 * s);
      const cuffGeo = new THREE.TorusGeometry(0.072 * s, 0.025 * s, 8, 18);
      const cuff = whiteFur(cuffGeo, 0.015 * s, [10, 2]);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.165 * s;
      hip.add(thigh, shaft, toe, sole, cuff);
      this.body.add(hip);
      this.legs.push(hip);
    }

    // Puffer jacket with a fluffy white hem, two golden buttons.
    const jacket = new THREE.Mesh(new THREE.CapsuleGeometry(0.17 * s, 0.12 * s, 6, 16), mat(0xffffff, { map: jacketTexture(), roughness: 0.6 }));
    jacket.scale.set(1, 1, 0.88);
    jacket.position.y = 0.54 * s;
    const hem = whiteFur(new THREE.TorusGeometry(0.17 * s, 0.032 * s, 8, 24), 0.02 * s, [14, 2]);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.39 * s;
    const buttons = new THREE.Group();
    for (const y of [0.5, 0.6]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.022 * s, 10, 8), mat(0xffc94a, { metalness: 0.7, roughness: 0.3 }));
      b.position.set(0, y * s, 0.155 * s);
      buttons.add(b);
    }

    // Arms: red sleeves with white cuffs and furry hands; they swing while running.
    this.arms = [];
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.18 * s, 0.63 * s, 0);
      shoulder.rotation.z = side * 0.35;
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.05 * s, 0.13 * s, 4, 10), mat(0xffffff, { map: jacketTexture(), roughness: 0.6 }));
      sleeve.position.y = -0.1 * s;
      const cuff = whiteFur(new THREE.TorusGeometry(0.05 * s, 0.02 * s, 8, 14), 0.012 * s, [8, 2]);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.2 * s;
      const hand = furry(new THREE.SphereGeometry(0.05 * s, 12, 8), 0.02 * s, [2, 1]);
      hand.position.y = -0.25 * s;
      shoulder.add(sleeve, cuff, hand);
      this.body.add(shoulder);
      this.arms.push(shoulder);
    }

    // Scarf around the neck.
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.14 * s, 0.045 * s, 8, 24),
      new THREE.MeshStandardMaterial({ map: scarfTexture(), roughness: 0.9 }),
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.72 * s;
    const scarfEnd = new THREE.Mesh(new THREE.BoxGeometry(0.07 * s, 0.16 * s, 0.025 * s), scarf.material);
    scarfEnd.position.set(0.07 * s, 0.64 * s, 0.16 * s);
    scarfEnd.rotation.z = 0.15;

    // Head: a furry ball with tufty ears, amber eyes, frowning brows and a grin.
    const head = new THREE.Group();
    head.position.y = 0.9 * s;
    head.add(furry(new THREE.SphereGeometry(0.23 * s, 24, 16), 0.028 * s, [3, 2]));
    for (const side of [-1, 1]) {
      const ear = furry(new THREE.ConeGeometry(0.06 * s, 0.16 * s, 10), 0.02 * s, [2, 1]);
      ear.position.set(side * 0.24 * s, 0.0, 0);
      ear.rotation.z = side * -1.2;
      head.add(ear);
      const white = new THREE.Mesh(new THREE.SphereGeometry(0.075 * s, 16, 12), mat(AMBER, { emissive: AMBER, emissiveIntensity: 0.35, roughness: 0.3 }));
      white.scale.set(1, 0.8, 0.6);
      white.position.set(side * 0.085 * s, 0.02 * s, 0.21 * s);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.03 * s, 12, 8), mat(0x111111));
      pupil.position.set(side * 0.08 * s, 0.02 * s, 0.255 * s);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 0.024 * s, 0.03 * s), mat(0x1d1a1a));
      brow.position.set(side * 0.085 * s, 0.09 * s, 0.235 * s);
      brow.rotation.z = side * -0.4; // a sly frown
      head.add(white, pupil, brow);
    }
    const grin = new THREE.Mesh(new THREE.TorusGeometry(0.08 * s, 0.014 * s, 6, 16, Math.PI), mat(0x3a1d0c));
    grin.position.set(0, -0.08 * s, 0.2 * s);
    grin.rotation.set(-0.3, 0, Math.PI);
    head.add(grin);

    // Knitted beanie with an ornament band and a fluffy pompom.
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.235 * s, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      mat(0xffffff, { map: beanieTexture(), roughness: 1 }),
    );
    beanie.scale.set(1, 0.85, 1);
    beanie.position.set(0, 0.13 * s, -0.04 * s);
    beanie.rotation.x = -0.5; // pushed back, so the face shows
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * s, 0.24 * s, 0.065 * s, 24, 1, true), mat(0xffffff, { map: bandTexture(), roughness: 1, side: THREE.DoubleSide }));
    band.position.set(0, 0.135 * s, -0.05 * s);
    band.rotation.x = -0.5;
    const pompom = whiteFur(new THREE.SphereGeometry(0.055 * s, 14, 10), 0.03 * s, [3, 2]);
    pompom.position.set(0, 0.3 * s, -0.2 * s);
    head.add(beanie, band, pompom);
    this.head = head;

    // Sack on the back; grows a bit and shows the gift while carrying one.
    this.sack = new THREE.Group();
    const sackBody = new THREE.Mesh(new THREE.SphereGeometry(0.17 * s, 14, 10), mat(0x8a5a2b));
    sackBody.scale.set(1, 1.15, 0.9);
    const knot = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.06 * s, 0.08 * s, 8), mat(0x6b4220));
    knot.position.y = 0.2 * s;
    this.loot = giftMesh(0xffffff, 0.16 * s);
    this.loot.position.y = 0.25 * s;
    this.loot.rotation.set(0.3, 0.4, 0.2);
    this.sack.add(sackBody, knot, this.loot);
    this.sack.position.set(0, 0.6 * s, -0.24 * s);

    this.body.add(jacket, hem, buttons, scarf, scarfEnd, head, this.sack);
    this.body.traverse((o) => {
      if (o.isMesh && !o.material.transparent) o.castShadow = true;
    });
    this.furColor = null;

    // Stun stars circling over his head.
    this.stars = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.07 * s), mat(0xffd76a, { emissive: 0xffb300, emissiveIntensity: 0.8 }));
      const a = (i / 3) * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.3 * s, 0, Math.sin(a) * 0.3 * s);
      this.stars.add(st);
    }
    this.stars.position.y = 1.3 * s;
    this.root.add(this.stars);

    // Health bar: always faces the camera.
    this.bar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.84 * s, 0.14 * s), new THREE.MeshBasicMaterial({ color: 0x0a1030, depthTest: false, transparent: true, opacity: 0.8 }));
    // The fill is transparent too, so it draws after the (transparent) background.
    this.fill = new THREE.Mesh(new THREE.PlaneGeometry(0.76 * s, 0.09 * s), new THREE.MeshBasicMaterial({ color: 0xe8384f, depthTest: false, transparent: true }));
    this.fill.geometry.translate(0.38 * s, 0, 0); // scale from the left edge
    this.fill.position.x = -0.38 * s;
    bg.renderOrder = 20;
    this.fill.renderOrder = 21;
    this.bar.add(bg, this.fill);
    this.bar.position.y = 1.5 * s;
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

    // Jump out of the nest, then he runs on his legs (faster while dashing).
    let y = 0;
    let scale = 1;
    let swing = 0;
    if (this.jump > 0) {
      this.jump = Math.max(0, this.jump - dt);
      const t = 1 - this.jump / JUMP_TIME;
      y += Math.sin(Math.PI * t) * 1.6;
      scale = 0.4 + 0.6 * Math.min(1, t * 1.5);
    } else if (b.moving && b.stun <= 0) {
      const rate = b.dashing ? 16 : 10;
      this.stride = (this.stride ?? 0) + dt * rate;
      swing = Math.sin(this.stride);
      y += Math.abs(Math.cos(this.stride)) * 0.05; // a little bounce on every step
    }
    // Ease the limbs back when he stops.
    this.swing = THREE.MathUtils.lerp(this.swing ?? 0, swing, Math.min(1, 18 * dt));
    this.legs[0].rotation.x = this.swing * 0.7;
    this.legs[1].rotation.x = -this.swing * 0.7;
    this.arms[0].rotation.x = -this.swing * 0.8;
    this.arms[1].rotation.x = this.swing * 0.8;
    this.head.rotation.z = Math.sin((this.stride ?? 0) * 0.5) * 0.05;
    this.body.rotation.z = b.stun > 0 ? Math.sin(this.time * 20) * 0.12 : 0; // dizzy wobble
    this.body.position.y = y;
    this.body.rotation.x = b.moving ? (b.dashing ? 0.25 : 0.12) : 0; // leans into the run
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
    const look = b.frightened ? (flash ? 'flash' : 'fright') : 'lime';
    if (look !== this.furColor) {
      this.furColor = look;
      const [root, tip] = { lime: [FUR_ROOT, FUR_TIP], fright: [FRIGHT_ROOT, FRIGHT_TIP], flash: [FLASH_ROOT, FLASH_TIP] }[look];
      for (const f of this.furs) setFurColors(f, root, tip);
      for (const m of this.furCores) {
        m.color.setHex(root);
        m.emissive.setHex(root);
      }
    }

    this.stars.visible = b.stun > 0;
    this.stars.rotation.y += dt * 6;

    this.fill.scale.x = Math.max(0.001, b.health / b.maxHealth);
    this.bar.quaternion.copy(this.camera.quaternion);
  }
}
