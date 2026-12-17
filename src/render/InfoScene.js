import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CONFIG } from '../config.js';
import { bus } from '../core/EventBus.js';
import { MeltSnow, MAX_DEPTH } from './MeltSnow.js';
import { snowCanvas, TILE } from './SnowField.js';
import { furShells } from './Fur.js';
import { snowRulesCanvas } from './SnowWriting.js';
import { giftMesh } from './GiftModel.js';

const PEE = 0xffeb7a; // light lemon
const SPLASH_DROPS = 10;
const SNOW_TOP = MAX_DEPTH + 0.02; // height of the info page's fresh snow layer
const LEGS_TIME = 0.7; // seconds for the legs to step in or out
// Easter egg: a gift buried in the snow; the stream can melt the snow off it.
const SECRET_SIZE = 0.36; // its top stays just under the fresh snow
const SECRET_REVEAL = 0.5; // how melted the snow over it must be to see and take it

const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

/**
 * The info page's snow: the snow field's look (same tile and tint) with the
 * rules pressed into it. `w` × `h` pixels for `worldW` world units across;
 * `text` = the rules canvas, centred at (`tx`, `ty`) pixels.
 */
function infoSnowCanvas(w, h, worldW, text, tx, ty) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const tile = snowCanvas();
  const pattern = ctx.createPattern(tile, 'repeat');
  const scale = (w / worldW) * (TILE / tile.width);
  pattern.setTransform(new DOMMatrix().scale(scale));
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  // Same tint as the snow field's material.
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = `#${new THREE.Color(CONFIG.colors.snowShade).getHexString()}`;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(text, tx - text.width / 2, ty - text.height / 2);
  return c;
}

/** Shaggy lime leg in a red Christmas boot, `height` tall, standing at the origin, toes towards -z. */
function makeLeg(radius, height) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(radius * 0.85, radius * 1.0, height, 24, 40, true);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = 1 + Math.sin(v.y * 3 / radius + Math.atan2(v.z, v.x) * 3) * 0.05;
    pos.setXYZ(i, v.x * k, v.y, v.z * k);
  }
  geo.computeVertexNormals();
  // Solid core in the root colour, with long fluffy fur around it.
  const shin = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x86c41c, emissive: 0x86c41c, emissiveIntensity: 0.15, roughness: 1 }));
  shin.add(furShells(geo, { length: radius * 0.5, root: 0x8ccc1e, tip: 0xf0ff8a, repeat: [4, 22], droop: 0.6 }));
  shin.position.y = height / 2 + radius * 4; // starts inside the boot
  g.add(shin);

  // A red Christmas boot: shaft, toe pointing away from the camera, black
  // sole, a fluffy white cuff and a little golden bell.
  const red = new THREE.MeshStandardMaterial({ color: 0xc8202e, roughness: 0.55 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 1 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.15, radius * 1.2, radius * 4.4, 16), red);
  shaft.position.y = radius * 2.4;
  const toe = new THREE.Mesh(new RoundedBoxGeometry(radius * 2.3, radius * 1.3, radius * 3.6, 4, radius * 0.6), red);
  toe.position.set(0, radius * 0.8, -radius * 1.1);
  const sole = new THREE.Mesh(new RoundedBoxGeometry(radius * 2.45, radius * 0.35, radius * 3.8, 2, radius * 0.15), new THREE.MeshStandardMaterial({ color: 0x1d1a1a, roughness: 0.8 }));
  sole.position.set(0, radius * 0.18, -radius * 1.1);
  const cuffGeo = new THREE.TorusGeometry(radius * 1.2, radius * 0.38, 12, 32);
  const cuff = new THREE.Mesh(cuffGeo, white);
  cuff.add(furShells(cuffGeo, { layers: 16, length: radius * 0.3, root: 0xe2e2dc, tip: 0xffffff, repeat: [14, 3], droop: 0 }));
  cuff.rotation.x = Math.PI / 2;
  cuff.position.y = radius * 4.6;
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.32, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xffc94a, metalness: 0.7, roughness: 0.3, emissive: 0x553300, emissiveIntensity: 0.4 }),
  );
  bell.position.set(0, radius * 4.0, radius * 1.3); // on the heel, facing the camera
  g.add(shaft, toe, sole, cuff, bell);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}

/**
 * The how-to-play page: a patch of snow to the left of the square with the
 * rules written in it. Svarliuk stands over the view (only his legs are seen,
 * the camera is behind him, between them), and a click on the snow makes
 * him leave a yellow mark there. Purely a view; it never touches game logic.
 */
export class InfoScene {
  constructor(scene, camera, canvas) {
    this.scene = scene;
    this.cam = camera; // our Camera wrapper
    this.canvas = canvas;
    this.group = new THREE.Group();
    this.group.name = 'info';
    this.group.visible = false;
    scene.add(this.group);
    this.isOpen = false;
    this.time = 0;
    this.legsT = 0; // 0 = legs up out of view, 1 = standing
    this.legsDir = 0;

    // The stream: a thin tube along a curve (rebuilt each frame) and a few splash drops.
    const peeMat = new THREE.MeshStandardMaterial({ color: PEE, emissive: PEE, emissiveIntensity: 0.3, roughness: 0.15, transparent: true, opacity: 0.8 });
    this.tube = new THREE.Mesh(new THREE.BufferGeometry(), peeMat);
    this.tube.frustumCulled = false;
    this.tube.visible = false;
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), peeMat, SPLASH_DROPS);
    this.drops.count = 0;
    this.drops.frustumCulled = false;
    this.group.add(this.tube, this.drops);
    this.curvePart = new THREE.Curve();
    this.curvePart.getPoint = (t, out = new THREE.Vector3()) => {
      const st = this.stream;
      return this.#curve(st.tail + (st.front - st.tail) * t, out);
    };
    this.stream = null; // { target, front, tail, active }

    // Whether the buried gift is there this time (Game decides before each visit).
    this.secretEnabled = false;
    this.secret = null;

    this.raycaster = new THREE.Raycaster();
    this.ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -SNOW_TOP);
    this.#bindPointer();
  }

  /** Builds the page for the current view; `boardSize` = the square's size in world units. */
  #build(boardSize) {
    for (const o of [this.snow?.mesh, this.snow?.steam, this.legs, this.secret?.mesh]) if (o) this.group.remove(o);
    if (this.snow) {
      this.snow.mesh.geometry.dispose();
      this.snow.mesh.material.map.dispose();
    }
    const c = this.cam.ortho;
    const viewW = c.right - c.left;
    const viewH = c.top - c.bottom;
    const elev = Math.asin(this.cam.dir.y);
    this.offset = this.cam.leftOnGround.multiplyScalar(Math.max(boardSize * 1.6, viewW * 1.05));

    // The page is seen through the tilted game camera: find where screen
    // points land on the ground by casting rays from where the camera will be.
    // (sx, sy) are offsets from the screen centre in units of the flat view.
    const eye = this.cam.viewFrom(this.offset);
    const ray = new THREE.Raycaster();
    const toGround = (sx, sy, y = 0) => {
      ray.setFromCamera(new THREE.Vector2(sx / (viewW / 2), sy / (viewH / 2)), eye);
      const p = new THREE.Vector3();
      ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p);
      return p;
    };

    // Soft snow that can melt, with the rules pressed into it. It covers more
    // than the view and fades out at its edges into the snow field.
    const yaw = Math.atan2(this.cam.dir.x, this.cam.dir.z);
    this.dropSize = viewH * 0.006;
    const patchW = viewW * 1.4;
    const patchD = (viewH * 1.4) / Math.sin(elev);
    const pxPerUnit = Math.min(2800 / patchW, 4096 / patchD);
    const cw = Math.round(patchW * pxPerUnit);
    const ch = Math.round(patchD * pxPerUnit);
    // The text sheet, stretched along the view so it reads straight.
    const sheetW = viewW * (this.portrait ? 0.68 : 0.56);
    const sheetD = (viewH * 0.78) / Math.sin(elev);
    const text = snowRulesCanvas(Math.round(sheetW * pxPerUnit), Math.round(sheetD * pxPerUnit * Math.sin(elev)));
    // Text is drawn for the screen; stretch it along the ground.
    const stretched = document.createElement('canvas');
    stretched.width = text.width;
    stretched.height = Math.round(sheetD * pxPerUnit);
    stretched.getContext('2d').drawImage(text, 0, 0, stretched.width, stretched.height);
    const textShift = ((viewH * 0.02) / Math.sin(elev)) * pxPerUnit;
    const map = new THREE.CanvasTexture(infoSnowCanvas(cw, ch, patchW, stretched, cw / 2, ch / 2 - textShift));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    this.snow = new MeltSnow(patchW, patchD, map, { cellSize: viewH * 0.009 });
    // Lay it flat, then turn it so the top of the text points up the screen.
    this.snow.mesh.rotation.order = 'YXZ';
    this.snow.mesh.rotation.set(-Math.PI / 2, yaw, 0);
    // A fresh layer of snow on top of the field, thick enough to melt into.
    this.snow.mesh.position.copy(toGround(0, viewH * 0.07)).setY(SNOW_TOP);
    this.snow.mesh.updateMatrixWorld();
    this.group.add(this.snow.mesh, this.snow.steam);

    // The buried gift: somewhere new on every visit, under the fresh snow.
    this.secret = null;
    if (this.secretEnabled) {
      const spot = toGround((Math.random() - 0.5) * viewW * 0.6, (Math.random() * 0.55 - 0.28) * viewH);
      const mesh = giftMesh(0xe8384f, SECRET_SIZE);
      mesh.position.set(spot.x, 0.03 + (SECRET_SIZE * 0.85) / 2, spot.z);
      mesh.rotation.y = Math.random() * Math.PI;
      mesh.traverse((o) => {
        if (o.material) o.material = o.material.clone();
      });
      this.group.add(mesh);
      this.secret = { mesh, at: spot.setY(SNOW_TOP), revealed: false, taken: 0 };
    }

    // Svarliuk's legs at the screen edges, tall enough to leave the top of the screen.
    this.legs = new THREE.Group();
    const radius = viewW * 0.05;
    const footY = -viewH * 0.3;
    // Tall enough to leave the top of the screen, but below the camera.
    const camHeight = eye.position.y;
    const height = Math.min((viewH * 1.0) / Math.cos(elev) + radius * 4, camHeight * 0.92);
    this.legParts = [];
    for (const side of [-1, 1]) {
      // Nearer the camera things look bigger, so the legs there are thinner.
      const foot = toGround(side * (viewW / 2 - radius * (this.portrait ? 0.7 : 1.9)), footY);
      const near = foot.distanceTo(eye.position) / this.cam.distance;
      const leg = makeLeg(radius * near, height);
      leg.rotation.y = yaw - side * 0.45; // toes turned a little outwards, so the boots show
      // On narrow screens the legs stand half off the screen, to leave room for the rules.
      leg.position.copy(foot);
      leg.userData.base = leg.position.clone();
      this.legs.add(leg);
      this.legParts.push(leg);
    }
    this.legLift = viewH * 1.6; // how far up the legs go when stepping out
    this.group.add(this.legs);

    // The stream starts just above the top of the screen, between the legs.
    // A vertical line shows as vertical on screen, shortened by cos(elevation).
    this.source = new THREE.Vector3();
    ray.setFromCamera(new THREE.Vector2(0, 1.1), eye);
    ray.ray.at(this.cam.distance * 0.45, this.source);
  }

  get portrait() {
    return this.cam.aspect < 1;
  }

  /** Slide over to the page; `done` runs when the camera has arrived. */
  open(boardSize, done) {
    if (this.isOpen) return;
    this.isOpen = true;
    this.boardSize = boardSize;
    this.#build(boardSize);
    this.group.visible = true;
    this.legsT = 0;
    this.legsDir = 0;
    this.cam.panTo(this.offset, 1.1, () => {
      this.legsDir = 1; // Svarliuk steps in once we are there
      done?.();
    });
    this.canvas.classList.add('info-mode');
  }

  /** Slide back to the square; `done` runs when the camera is back. */
  close(done) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.#stopStream(true);
    this.legsDir = -1;
    this.canvas.classList.remove('info-mode', 'secret-hover');
    setTimeout(() => {
      this.cam.panTo(new THREE.Vector3(), 1.0, () => {
        this.group.visible = false;
        done?.();
      });
    }, LEGS_TIME * 500);
  }

  /** Re-lay the page after the screen changes size. */
  resize() {
    if (!this.isOpen) return;
    this.#build(this.boardSize);
    this.cam.offset.copy(this.offset);
    this.cam.fitToBoard(this.cam.board.width, this.cam.board.height);
  }

  #groundPoint(e) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.cam.camera);
    return this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
  }

  #bindPointer() {
    const ready = () => this.isOpen && !this.cam.pan && this.legsT > 0.95;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!ready()) return;
      const p = this.#groundPoint(e);
      if (!p) return;
      if (this.#takeSecret(e, p)) return;
      this.canvas.setPointerCapture?.(e.pointerId);
      this.stream = { target: p, front: 0, tail: 0, active: true };
    });
    this.canvas.addEventListener('pointermove', (e) => {
      const p = this.#groundPoint(e);
      // A hand over the uncovered gift: it can be taken.
      this.canvas.classList.toggle('secret-hover', !this.stream?.active && !!p && this.#overSecret(e, p));
      if (!this.stream?.active) return;
      if (p) this.stream.target.copy(p);
    });
    const up = () => this.#stopStream(false);
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
  }

  /** A tap on the uncovered gift takes it (instead of starting the stream). */
  #takeSecret(e, p) {
    if (!this.#overSecret(e, p)) return false;
    this.secret.taken = 0.001;
    this.canvas.classList.remove('secret-hover');
    bus.emit('secretGift');
    return true;
  }

  /** Is the pointer on the uncovered (takeable) gift? */
  #overSecret(e, p) {
    const s = this.secret;
    if (!this.isOpen || !s?.revealed || s.taken) return false;
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.cam.camera);
    const hit = this.raycaster.intersectObject(s.mesh, true).length > 0;
    const near = Math.hypot(p.x - s.at.x, p.z - s.at.z) < SECRET_SIZE * 1.6;
    return hit || near;
  }

  #updateSecret(dt) {
    const s = this.secret;
    if (!s) return;
    if (!s.revealed && this.snow.meltValue(s.at) > SECRET_REVEAL) {
      s.revealed = true;
      bus.emit('secretReveal');
    }
    if (s.revealed && !s.taken) {
      // Shines so the player notices it can be taken.
      const glow = 0.35 + 0.35 * Math.sin(this.time * 6);
      s.mesh.traverse((o) => {
        if (o.material?.emissive) {
          o.material.emissive.setHex(0xffd76a);
          o.material.emissiveIntensity = glow;
        }
      });
    }
    if (s.taken) {
      // Pops out of the snow, spins and is gone.
      s.taken += dt;
      const k = Math.min(1, s.taken / 0.9);
      s.mesh.position.y = 0.03 + (SECRET_SIZE * 0.85) / 2 + k * 1.6;
      s.mesh.rotation.y += dt * 8;
      s.mesh.scale.setScalar(Math.max(0.001, 1 + k * 0.6 - k * k * 1.6));
      if (k >= 1) {
        this.group.remove(s.mesh);
        this.secret = null;
      }
    }
  }

  #stopStream(now) {
    if (!this.stream) return;
    this.stream.active = false;
    this.#quiet();
    if (now) this.#endStream();
  }

  /** Tells the audio the stream has stopped hitting the snow (once). */
  #quiet() {
    if (!this.peeing) return;
    this.peeing = false;
    bus.emit('peeStop');
  }

  #endStream() {
    this.#quiet();
    this.stream = null;
    this.drops.count = 0;
    this.tube.visible = false;
  }

  /** Point on the stream curve, u from 0 (source) to 1 (snow). */
  #curve(u, out) {
    const s = this.source;
    const t = this.stream.target;
    // Quadratic Bezier: out and forward first, then falling onto the snow.
    const cx = s.x + (t.x - s.x) * 0.55;
    const cz = s.z + (t.z - s.z) * 0.55;
    const cy = s.y * 0.95;
    const a = (1 - u) * (1 - u);
    const b = 2 * (1 - u) * u;
    const c = u * u;
    return out.set(a * s.x + b * cx + c * t.x, a * s.y + b * cy + c * t.y, a * s.z + b * cz + c * t.z);
  }

  update(dt) {
    this.time += dt;
    // Legs: step in with a little bounce, step out upwards.
    if (this.legsDir) {
      this.legsT = THREE.MathUtils.clamp(this.legsT + (this.legsDir * dt) / LEGS_TIME, 0, 1);
      if (this.legsT === 0 || this.legsT === 1) this.legsDir = 0;
    }
    if (this.legParts && this.group.visible) {
      const k = this.legsDir < 0 ? this.legsT * this.legsT : easeOutBack(this.legsT);
      this.legParts.forEach((leg, i) => {
        const sway = Math.sin(this.time * 1.6 + i * Math.PI) * 0.04;
        leg.position.copy(leg.userData.base);
        leg.position.y += (1 - k) * this.legLift + Math.max(0, sway) * this.legLift * 0.05;
        leg.visible = this.legsT > 0;
      });
    }

    if (this.group.visible) this.snow?.update(dt);
    if (this.group.visible) this.#updateSecret(dt);

    // Stream.
    const st = this.stream;
    if (!st) return;
    const flow = dt / 0.15; // the stream reaches the snow almost at once
    if (st.active) st.front = Math.min(1, st.front + flow);
    else {
      st.front = Math.min(1, st.front + flow);
      st.tail = Math.min(1, st.tail + flow);
    }
    // Warm water melts the snow where it lands.
    if (st.front >= 1 && st.tail < 1) {
      // The first splash melts a hollow right away; then it keeps spreading.
      if (!st.landed) {
        st.landed = true;
        if (st.active) {
          this.peeing = true;
          bus.emit('peeStart');
        }
        this.snow.meltAt(st.target, 0.8, this.dropSize * 7);
      }
      this.snow.meltAt(st.target, dt * 3, this.dropSize * 5);
    }
    if (st.tail >= 1) {
      this.#endStream();
      return;
    }
    // Tube from the tail to the front of the stream, with a slight wobble in thickness.
    this.tube.geometry.dispose();
    const r = this.dropSize * (1.1 + Math.sin(this.time * 20) * 0.15);
    this.tube.geometry = new THREE.TubeGeometry(this.curvePart, 48, r, 6, false);
    this.tube.visible = st.front > st.tail;

    // Splash drops jumping off the snow where the stream lands.
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    let n = 0;
    if (st.front >= 1 && st.tail <= 0) {
      for (let i = 0; i < SPLASH_DROPS; i++) {
        const k = (this.time * 2.5 + i / SPLASH_DROPS) % 1;
        const a = i * 2.4 + Math.floor(this.time * 2.5 + i / SPLASH_DROPS) * 1.3;
        const d = this.dropSize * 10 * k;
        p.set(st.target.x + Math.cos(a) * d, st.target.y + this.dropSize * 14 * k * (1 - k), st.target.z + Math.sin(a) * d);
        const sr = this.dropSize * 0.8 * (1 - k);
        m.compose(p, q, new THREE.Vector3(sr, sr, sr));
        this.drops.setMatrixAt(n++, m);
      }
    }
    this.drops.count = n;
    this.drops.instanceMatrix.needsUpdate = true;
  }
}
