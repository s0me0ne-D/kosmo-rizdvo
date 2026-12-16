import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const PEE = 0xffd83a;
const SPLASH_DROPS = 10;
const MAX_STAINS = 400;
const STAIN_EVERY = 0.06; // seconds between stain spots while the stream lands
const LEGS_TIME = 0.7; // seconds for the legs to step in or out

/** The how-to-play text, written in the snow. */
const TITLE = 'Як грати';
const LINES = [
  'Стрілки або WASD: крок на одну клітинку. Затисни, щоб їхати далі.',
  'Збери всі подаруночки: вони летять під ялинку. Цукерки дають очки.',
  'Колючки забирають життя. Сварлюк краде подарунки з-під ялинки.',
  'Зірка дає силу: Турбо-двигун, Святковий дух, Магніт або Ракетницю.',
  'Святковий дух: Колючки тікають, і їх можна збити. Ракетниця: пробіл стріляє цукеркою.',
  'Esc або P: пауза.',
];
const FOOTER = 'P.S. Сварлюк теж тут. Клікни по снігу, якщо не боїшся.';

const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

/** Word-wrap `text` to `width` pixels with the current ctx font. */
function wrap(ctx, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Text pressed into the snow: blue-grey letters with a light rim, on a
 * transparent canvas of `w` × `h` pixels. The font size is picked to fit.
 */
function snowTextCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const pad = w * 0.04;
  const font = (size, weight = 700) => `${weight} ${size}px Rubik, system-ui, sans-serif`;

  // Largest size at which everything fits.
  let size = Math.floor(w / 14);
  let layout;
  for (; size > 10; size -= 2) {
    ctx.font = font(size);
    const body = LINES.map((l) => wrap(ctx, `• ${l}`, w - pad * 2));
    ctx.font = font(size * 0.85, 500);
    const foot = wrap(ctx, FOOTER, w - pad * 2);
    const lineH = size * 1.28;
    const height = size * 2.2 + body.flat().length * lineH + (body.length - 1) * size * 0.35 + size * 0.8 + foot.length * lineH * 0.85;
    if (height <= h - pad * 2) {
      layout = { body, foot, lineH, height };
      break;
    }
  }
  if (!layout) return c;

  // Pressed-in look: light rim below, darker groove on top.
  const press = (text, x, y, align = 'left') => {
    ctx.textAlign = align;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fillText(text, x + size * 0.03, y + size * 0.05);
    ctx.fillStyle = '#4f6390';
    ctx.fillText(text, x, y);
  };
  ctx.textBaseline = 'top';
  let y = (h - layout.height) / 2;
  ctx.font = font(size * 1.6, 800);
  press(TITLE, w / 2, y, 'center');
  y += size * 2.2;
  ctx.font = font(size);
  for (const block of layout.body) {
    for (const line of block) {
      press(line, pad, y);
      y += layout.lineH;
    }
    y += size * 0.35;
  }
  y += size * 0.8 - size * 0.35;
  ctx.font = font(size * 0.85, 500);
  for (const line of layout.foot) {
    press(line, w / 2, y, 'center');
    y += layout.lineH * 0.85;
  }
  return c;
}

/** Soft, slightly uneven yellow spot for the stains in the snow. */
function stainTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 5; i++) {
    const x = size / 2 + (Math.random() - 0.5) * 18;
    const y = size / 2 + (Math.random() - 0.5) * 18;
    const r = 12 + Math.random() * 12;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(232, 196, 40, 0.55)');
    g.addColorStop(1, 'rgba(232, 196, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Strand map for shell fur: each texel is one hair, its brightness = how long it is. */
let strandTex = null;
function strandTexture() {
  if (strandTex) return strandTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 7000; i++) {
    const v = Math.floor(80 + Math.random() * 175);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.floor(Math.random() * size), Math.floor(Math.random() * size), 1, 1);
  }
  strandTex = new THREE.CanvasTexture(c);
  strandTex.wrapS = strandTex.wrapT = THREE.RepeatWrapping;
  strandTex.magFilter = THREE.LinearFilter;
  strandTex.minFilter = THREE.LinearFilter;
  strandTex.generateMipmaps = false;
  return strandTex;
}

/**
 * Shell fur: copies of `geometry` pushed out along the normals, each one
 * keeping only the hairs that are long enough (alphaTest on a strand map).
 * Roots are dark, tips light, and the hairs droop a little.
 */
function furShells(geometry, { layers = 22, length, root, tip, repeat, droop = 0.3 }) {
  const g = new THREE.Group();
  const base = strandTexture();
  const rootC = new THREE.Color(root);
  const tipC = new THREE.Color(tip);
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  for (let i = 1; i <= layers; i++) {
    const h = i / layers;
    const shell = geometry.clone();
    const p = shell.attributes.position;
    for (let k = 0; k < p.count; k++) {
      p.setXYZ(
        k,
        pos.getX(k) + nor.getX(k) * length * h,
        pos.getY(k) + nor.getY(k) * length * h - droop * length * h * h,
        pos.getZ(k) + nor.getZ(k) * length * h,
      );
    }
    const map = base.clone();
    map.repeat.set(repeat[0], repeat[1]);
    const mat = new THREE.MeshStandardMaterial({
      color: rootC.clone().lerp(tipC, Math.pow(h, 0.8)),
      // A little self-light keeps the fur bright and juicy under the cold night light.
      emissive: rootC.clone().lerp(tipC, h),
      emissiveIntensity: 0.18 + h * 0.12,
      alphaMap: map,
      alphaTest: 0.3 + h * 0.68,
      roughness: 0.95,
      side: THREE.DoubleSide,
    });
    g.add(new THREE.Mesh(shell, mat));
  }
  return g;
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

    // Stains left in the snow (a ring buffer of instances).
    this.stains = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: stainTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      MAX_STAINS,
    );
    this.stains.count = 0;
    this.stains.frustumCulled = false;
    this.stainNext = 0;
    this.scene.add(this.stains);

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
    this.stream = null; // { target, front, tail, active, stainTimer }

    this.raycaster = new THREE.Raycaster();
    this.ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.#bindPointer();
  }

  /** Builds the page for the current view; `boardSize` = the square's size in world units. */
  #build(boardSize) {
    for (const o of [this.textMesh, this.legs]) if (o) this.group.remove(o);
    const c = this.cam.camera;
    const viewW = c.right - c.left;
    const viewH = c.top - c.bottom;
    const elev = Math.asin(this.cam.dir.y);
    this.offset = this.cam.leftOnGround.multiplyScalar(Math.max(boardSize * 1.6, viewW * 1.05));

    // Where the view centre lands on the ground (the board centre may be off the screen centre).
    const centerScreenY = (c.top + c.bottom) / 2;
    const centerScreenX = (c.left + c.right) / 2;
    const camRight = new THREE.Vector3(this.cam.dir.z, 0, -this.cam.dir.x).normalize();
    const away = new THREE.Vector3(-this.cam.dir.x, 0, -this.cam.dir.z).normalize(); // up the screen
    const toGround = (sx, sy) =>
      this.offset.clone()
        .addScaledVector(camRight, centerScreenX + sx)
        .addScaledVector(away, (centerScreenY + sy) / Math.sin(elev));

    // The text: a flat sheet on the snow, stretched along the view so it reads straight.
    const sheetW = viewW * (this.portrait ? 0.52 : 0.56);
    const sheetH = viewH * 0.78;
    const px = 1400;
    const canvas = snowTextCanvas(px, Math.round((px * sheetH) / sheetW));
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.textMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(sheetW, sheetH / Math.sin(elev)),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, fog: false }),
    );
    // Lay it flat, then turn it so the top of the text points up the screen.
    this.textMesh.rotation.order = 'YXZ';
    this.textMesh.rotation.set(-Math.PI / 2, Math.atan2(this.cam.dir.x, this.cam.dir.z), 0);
    this.textMesh.position.copy(toGround(0, viewH * 0.02)).setY(0.01);
    this.group.add(this.textMesh);

    // Svarliuk's legs at the screen edges, tall enough to leave the top of the screen.
    this.legs = new THREE.Group();
    const radius = viewW * 0.05;
    const footY = -viewH * 0.3;
    const height = (viewH * 1.0) / Math.cos(elev) + radius * 4;
    const yaw = Math.atan2(this.cam.dir.x, this.cam.dir.z);
    this.legParts = [];
    for (const side of [-1, 1]) {
      const leg = makeLeg(radius, height);
      leg.rotation.y = yaw - side * 0.45; // toes turned a little outwards, so the boots show
      leg.position.copy(toGround(side * (viewW / 2 - radius * 1.9), footY));
      leg.userData.base = leg.position.clone();
      this.legs.add(leg);
      this.legParts.push(leg);
    }
    this.legLift = viewH * 1.6; // how far up the legs go when stepping out
    this.group.add(this.legs);

    // The stream starts just above the top of the screen, between the legs.
    // A vertical line shows as vertical on screen, shortened by cos(elevation).
    this.source = toGround(0, footY);
    this.source.y = (viewH * 0.5 - footY + viewH * 0.06) / Math.cos(elev);
    this.dropSize = viewH * 0.006;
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
    this.canvas.classList.remove('info-mode');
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
      this.canvas.setPointerCapture?.(e.pointerId);
      this.stream = { target: p, front: 0, tail: 0, active: true, stainTimer: 0 };
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.stream?.active) return;
      const p = this.#groundPoint(e);
      if (p) this.stream.target.copy(p);
    });
    const up = () => this.#stopStream(false);
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
  }

  #stopStream(now) {
    if (!this.stream) return;
    this.stream.active = false;
    if (now) this.#endStream();
  }

  #endStream() {
    this.stream = null;
    this.drops.count = 0;
    this.tube.visible = false;
  }

  #addStain(p) {
    const m = new THREE.Matrix4();
    const size = this.dropSize * (10 + Math.random() * 10);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
    const jitter = this.dropSize * 4;
    const pos = new THREE.Vector3(p.x + (Math.random() - 0.5) * jitter, 0.012, p.z + (Math.random() - 0.5) * jitter);
    m.compose(pos, q, new THREE.Vector3(size, 1, size));
    this.stains.setMatrixAt(this.stainNext, m);
    this.stainNext = (this.stainNext + 1) % MAX_STAINS;
    this.stains.count = Math.min(this.stains.count + 1, MAX_STAINS);
    this.stains.instanceMatrix.needsUpdate = true;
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

    // Stream.
    const st = this.stream;
    if (!st) return;
    const flow = dt / 0.35;
    if (st.active) st.front = Math.min(1, st.front + flow);
    else {
      st.front = Math.min(1, st.front + flow);
      st.tail = Math.min(1, st.tail + flow);
    }
    if (st.front >= 1 && st.tail < 1) {
      st.stainTimer -= dt;
      if (st.stainTimer <= 0) {
        this.#addStain(st.target);
        st.stainTimer = STAIN_EVERY;
      }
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
        p.set(st.target.x + Math.cos(a) * d, this.dropSize * 14 * k * (1 - k), st.target.z + Math.sin(a) * d);
        const sr = this.dropSize * 0.8 * (1 - k);
        m.compose(p, q, new THREE.Vector3(sr, sr, sr));
        this.drops.setMatrixAt(n++, m);
      }
    }
    this.drops.count = n;
    this.drops.instanceMatrix.needsUpdate = true;
  }
}
