import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Christmas-market decor for the level, all generated in code:
 * wooden market stalls (inner maze blocks), the stone wall texture
 * and small pine trees in planters.
 */

const WOOD = ['#8a5a32', '#7a4e2b', '#93633a', '#6f4526'];

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function texture(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Wooden plank wall with a warmly lit shop window; returns map + emissiveMap. */
function stallTextures() {
  const w = 128;
  const draw = (lit) => {
    const [c, ctx] = canvas(w, w);
    ctx.fillStyle = lit ? '#000' : '#7a4e2b';
    ctx.fillRect(0, 0, w, w);
    if (!lit) {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = WOOD[i % WOOD.length];
        ctx.fillRect(i * 16, 0, 15, w);
      }
      ctx.fillStyle = '#4a2e18'; // timber frame
      ctx.fillRect(0, 0, w, 8);
      ctx.fillRect(0, 0, 8, w);
      ctx.fillRect(w - 8, 0, 8, w);
    }
    // Shop window: warm light with a cross.
    ctx.fillStyle = lit ? '#ffc46b' : '#ffd98a';
    ctx.fillRect(28, 30, 72, 46);
    ctx.fillStyle = lit ? '#000' : '#4a2e18';
    ctx.fillRect(62, 30, 4, 46);
    ctx.fillRect(28, 51, 72, 4);
    if (!lit) {
      ctx.strokeStyle = '#4a2e18';
      ctx.lineWidth = 5;
      ctx.strokeRect(28, 30, 72, 46);
    }
    return texture(c);
  };
  return { map: draw(false), emissiveMap: draw(true) };
}

/** Striped awning fabric: `color` and white. */
function awningTexture(color) {
  const [c, ctx] = canvas(64, 16);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#f6f1e7' : color;
    ctx.fillRect(i * 8, 0, 8, 16);
  }
  // Scalloped lower edge.
  ctx.fillStyle = '#000';
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.arc(i * 8 + 4, 18, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  return texture(c);
}

/** Grey stone blocks with mortar, for the outer wall. */
export function stoneTexture() {
  const [c, ctx] = canvas(128, 128);
  ctx.fillStyle = '#6d6f78';
  ctx.fillRect(0, 0, 128, 128);
  const rows = 3;
  const h = 128 / rows;
  let seed = 3;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -24 : 0;
    while (x < 128) {
      const w = 40 + rand() * 24;
      const g = 150 + Math.floor(rand() * 22);
      ctx.fillStyle = `rgb(${g}, ${g + 2}, ${g + 10})`;
      ctx.beginPath();
      ctx.roundRect(x + 2, r * h + 2, w - 4, h - 4, 6);
      ctx.fill();
      x += w;
    }
  }
  const t = texture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Gable roof (triangular prism, ridge along x), base at y = 0. */
function roofGeometry(width, depth, height) {
  const shape = new THREE.Shape();
  shape.moveTo(-depth / 2, 0);
  shape.lineTo(depth / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  g.translate(0, 0, -width / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

/**
 * Wooden Christmas-market stalls for the inner maze blocks: plank walls with
 * lit shop windows, snowy roofs with wooden eaves, striped awnings over a
 * counter with goods, and two little lights. Everything instanced.
 */
export function marketStalls(grid, cells, rand) {
  const s = grid.cellSize;
  const group = new THREE.Group();
  const n = cells.length;
  if (!n) return group;

  const { map, emissiveMap } = stallTextures();
  const wall = new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffb050, emissiveIntensity: 1.1, roughness: 0.9 });
  const plain = new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.9 });
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9 * s, 1, 0.84 * s), [wall, wall, plain, plain, wall, wall], n);
  const eaves = new THREE.InstancedMesh(roofGeometry(1.06 * s, 1.08 * s, 0.28 * s), new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.9 }), n);
  const snow = new THREE.InstancedMesh(roofGeometry(1.08 * s, 1.04 * s, 0.31 * s), new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 1 }), n);
  const counter = new THREE.InstancedMesh(new THREE.BoxGeometry(0.78 * s, 0.1 * s, 0.16 * s), new THREE.MeshStandardMaterial({ color: 0x4a2e18, roughness: 0.9 }), n);
  const awningGeo = new THREE.PlaneGeometry(0.88 * s, 0.28 * s);
  awningGeo.rotateX(-Math.PI / 3); // slopes down and out from the wall
  const awnings = ['#c8323e', '#2f8a4f'].map(
    (color) => new THREE.InstancedMesh(awningGeo, new THREE.MeshStandardMaterial({ map: awningTexture(color), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }), n),
  );
  const goods = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1 * s, 0.08 * s, 0.08 * s), new THREE.MeshStandardMaterial({ roughness: 0.5 }), n * 3);
  // Little lanterns on posts at the front corners of every stall.
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018 * s, 0.022 * s, 0.4 * s, 6), new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.8 }), n * 2);
  const bulbs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.07 * s, 0.09 * s, 0.07 * s),
    new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffb44a, emissiveIntensity: 3 }),
    n * 2,
  );
  // Brick chimneys with a cap of snow on some of the roofs.
  const chimneys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12 * s, 0.3 * s, 0.12 * s), new THREE.MeshStandardMaterial({ color: 0x6a5a58, roughness: 0.95 }), n);
  const chimneyCaps = new THREE.InstancedMesh(new RoundedBoxGeometry(0.16 * s, 0.06 * s, 0.16 * s, 2, 0.02 * s), new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 1 }), n);
  chimneys.count = chimneyCaps.count = 0;
  const GOODS = [0xe8384f, 0xffc94a, 0x7ee081, 0x4fc3f7, 0xf06292, 0xffffff];

  const walls = new Set(cells.map((c) => `${c.x},${c.y}`));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const counts = [0, 0];
  awnings.forEach((a) => (a.count = 0));

  cells.forEach((c, i) => {
    const p = grid.toWorld(c.x, c.y);
    const h = (0.6 + rand() * 0.08) * s;
    m.compose(new THREE.Vector3(p.x, h / 2, p.z), q, new THREE.Vector3(1, h, 1));
    body.setMatrixAt(i, m);

    // Roof ridge along the row of stalls.
    const vertical = walls.has(`${c.x},${c.y - 1}`) || walls.has(`${c.x},${c.y + 1}`);
    const horizontal = walls.has(`${c.x - 1},${c.y}`) || walls.has(`${c.x + 1},${c.y}`);
    const rq = vertical && !horizontal ? turn : q;
    m.compose(new THREE.Vector3(p.x, h, p.z), rq, one);
    eaves.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(p.x, h + 0.04 * s, p.z), rq, one);
    snow.setMatrixAt(i, m);
    if (rand() < 0.4) {
      const off = 0.24 * s;
      // On the slope that faces the camera, half way up.
      const cx = rq === q ? p.x + off * 0.6 : p.x + off;
      const cz = rq === q ? p.z + off : p.z - off * 0.6;
      m.compose(new THREE.Vector3(cx, h + 0.22 * s, cz), q, one);
      chimneys.setMatrixAt(chimneys.count, m);
      m.compose(new THREE.Vector3(cx, h + 0.39 * s, cz), q, one);
      chimneyCaps.setMatrixAt(chimneys.count++, m);
      chimneyCaps.count = chimneys.count;
    }

    // Front (+z, towards the camera): counter, goods, awning and two lights.
    const fz = p.z + 0.47 * s;
    m.compose(new THREE.Vector3(p.x, 0.12 * s, fz), q, one);
    counter.setMatrixAt(i, m);
    for (let k = 0; k < 3; k++) {
      m.compose(new THREE.Vector3(p.x + (k - 1) * 0.22 * s, 0.21 * s, fz), q, one);
      goods.setMatrixAt(i * 3 + k, m);
      goods.setColorAt(i * 3 + k, new THREE.Color(GOODS[Math.floor(rand() * GOODS.length)]));
    }
    const a = awnings[Math.floor(rand() * 2)];
    m.compose(new THREE.Vector3(p.x, h - 0.1 * s, p.z + 0.5 * s), q, one);
    a.setMatrixAt(a.count++, m);
    for (const side of [-1, 1]) {
      const lx = p.x + side * 0.43 * s;
      const lz = p.z + 0.5 * s;
      m.compose(new THREE.Vector3(lx, 0.2 * s, lz), q, one);
      posts.setMatrixAt(counts[0], m);
      m.compose(new THREE.Vector3(lx, 0.44 * s, lz), q, one);
      bulbs.setMatrixAt(counts[0]++, m);
    }
  });

  for (const mesh of [body, eaves, snow, counter, goods, posts, chimneys, chimneyCaps, ...awnings]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  group.add(body, eaves, snow, counter, goods, posts, bulbs, chimneys, chimneyCaps, ...awnings);
  return group;
}

/** A small snowy pine tree in a wooden planter. */
export function pineInPlanter(s) {
  const g = new THREE.Group();
  const planter = new THREE.Mesh(new RoundedBoxGeometry(0.34 * s, 0.18 * s, 0.34 * s, 2, 0.03 * s), new THREE.MeshStandardMaterial({ color: 0x7a4e2b, roughness: 0.9 }));
  planter.position.y = 0.09 * s;
  g.add(planter);
  const green = new THREE.MeshStandardMaterial({ color: 0x1f6b45, roughness: 0.8 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 1 });
  [[0.2, 0.3, 0.32], [0.15, 0.26, 0.5], [0.09, 0.2, 0.66]].forEach(([r, h, y]) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r * s, h * s, 8), green);
    cone.position.y = y * s;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55 * s, h * 0.4 * s, 8), white);
    cap.position.y = (y + h * 0.32) * s;
    g.add(cone, cap);
  });
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}
