import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CONFIG } from '../config.js';
import { marketStalls, stoneTexture, pineInPlanter } from './MarketDecor.js';

const { tiles, colors } = CONFIG;

/** Small seeded random generator, so the decor looks the same every time. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Old-town paving: rows of rounded stones under a light, even dusting of
 * snow, drawn on a canvas in low contrast so it stays calm while playing.
 * One texture covers 2×2 cells.
 */
function cobbleTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const rand = rng(7);
  ctx.fillStyle = '#a9adb8'; // joints between the stones, close to the stone colour
  ctx.fillRect(0, 0, size, size);
  const rows = 8;
  const h = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -h * 0.6 : 0;
    while (x < size) {
      const w = h * (0.9 + rand() * 0.7);
      const shade = 186 + Math.floor(rand() * 12); // low contrast, so it does not flicker
      const warm = Math.floor(rand() * 5);
      ctx.fillStyle = `rgb(${shade + warm}, ${shade}, ${shade + 12 - warm})`;
      ctx.beginPath();
      ctx.roundRect(x + 2, r * h + 2, w - 4, h - 4, 14);
      ctx.fill();
      x += w;
    }
  }
  // Snow dust: soft white patches, heavier in the stone joints.
  for (let i = 0; i < 40; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 40 + rand() * 60;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(244, 248, 255, 0.35)');
    g.addColorStop(1, 'rgba(244, 248, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Snow drifts piled around the square: lumpy white mounds, one InstancedMesh. */
function snowDrifts(grid, rand) {
  const s = grid.cellSize;
  const hw = grid.worldWidth / 2;
  const hd = grid.worldDepth / 2;
  const spots = [];
  const step = 0.55 * s;
  // Walk around the outline of the square, two loose rows of mounds.
  const outline = [];
  for (let x = -hw; x <= hw; x += step) outline.push([x, -hd, 0, -1], [x, hd, 0, 1]);
  for (let z = -hd; z <= hd; z += step) outline.push([-hw, z, -1, 0], [hw, z, 1, 0]);
  for (const [x, z, nx, nz] of outline) {
    for (let row = 0; row < 2; row++) {
      const out = (0.35 + row * 0.75 + rand() * 0.4) * s;
      const jitter = (rand() - 0.5) * step;
      spots.push({
        x: x + nx * out + (nz ? jitter : 0),
        z: z + nz * out + (nx ? jitter : 0),
        sx: (0.55 + rand() * 0.5) * s,
        sy: (0.25 + rand() * (row ? 0.35 : 0.25)) * s,
        sz: (0.55 + rand() * 0.5) * s,
        ry: rand() * Math.PI,
      });
    }
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 2),
    new THREE.MeshStandardMaterial({ color: colors.snow, roughness: 1 }),
    spots.length,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  spots.forEach((p, i) => {
    q.setFromEuler(e.set(0, p.ry, 0));
    m.compose(new THREE.Vector3(p.x, -0.05 * s, p.z), q, new THREE.Vector3(p.sx, p.sy, p.sz));
    mesh.setMatrixAt(i, m);
  });
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

/** Old street lamp: a dark iron post with a warm glowing lantern. */
function lantern(s) {
  const g = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x1d2230, roughness: 0.6, metalness: 0.4 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.07 * s, 1.3 * s, 8), iron);
  post.position.y = 0.65 * s;
  const lamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.2 * s, 0.24 * s, 0.2 * s),
    new THREE.MeshStandardMaterial({ color: colors.lantern, emissive: colors.lantern, emissiveIntensity: 1.4 }),
  );
  lamp.position.y = 1.42 * s;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.17 * s, 0.14 * s, 4), iron);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 1.61 * s;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: colors.snow, roughness: 1 }));
  cap.position.y = 1.66 * s;
  post.castShadow = lamp.castShadow = true;
  g.add(post, lamp, roof, cap);
  return g;
}

/**
 * Builds the 3D level for a Grid: a snowy old-town square (paved like the
 * market square of an old city) with a Christmas market: wooden stalls as
 * the inner maze blocks, a snowy stone wall around it, pines in planters,
 * snow drifts and
 * street lamps around it, the Christmas tree and Svarliuk's nest.
 * Returns a Group so the whole level can be removed at once.
 */
export function buildLevel(grid) {
  const group = new THREE.Group();
  group.name = 'level';
  const s = grid.cellSize;
  const rand = rng(grid.width * 31 + grid.height);

  // Snow base under everything, a bit wider than the square.
  const base = new THREE.Mesh(
    new RoundedBoxGeometry(grid.worldWidth + 3.2 * s, 0.6 * s, grid.worldDepth + 3.2 * s, 4, 0.28 * s),
    new THREE.MeshStandardMaterial({ color: colors.snowShade, roughness: 1 }),
  );
  base.position.y = -0.31 * s;
  base.receiveShadow = true;
  group.add(base);

  // The square itself: paving stones dusted with snow.
  const paving = cobbleTexture();
  paving.repeat.set(grid.width / 2, grid.height / 2);
  const square = new THREE.Mesh(
    new THREE.PlaneGeometry(grid.worldWidth, grid.worldDepth),
    new THREE.MeshStandardMaterial({ map: paving, color: 0xaaa9b8, roughness: 0.85 }),
  );
  square.rotation.x = -Math.PI / 2;
  square.position.y = 0.002;
  square.receiveShadow = true;
  group.add(square);

  // Outer ring = snowy stone wall around the square; inner blocks = Christmas-market stalls.
  const isEdge = (c) => c.x === 0 || c.y === 0 || c.x === grid.width - 1 || c.y === grid.height - 1;
  const all = grid.findAll(tiles.WALL);
  const walls = all.filter(isEdge);
  group.add(marketStalls(grid, all.filter((c) => !isEdge(c)), rand));

  // Stone wall: grey blocks with mortar, a lumpy cap of snow on top.
  const wallHeight = 0.5 * s;
  const stone = stoneTexture();
  const wallMesh = new THREE.InstancedMesh(
    new RoundedBoxGeometry(0.98 * s, wallHeight, 0.98 * s, 2, 0.05 * s),
    new THREE.MeshStandardMaterial({ map: stone, roughness: 0.95 }),
    walls.length,
  );
  const capMesh = new THREE.InstancedMesh(
    new RoundedBoxGeometry(1.02 * s, 0.14 * s, 1.02 * s, 3, 0.06 * s),
    new THREE.MeshStandardMaterial({ color: colors.snow, roughness: 1 }),
    walls.length,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  walls.forEach((c, i) => {
    const p = grid.toWorld(c.x, c.y);
    m.makeTranslation(p.x, wallHeight / 2, p.z);
    wallMesh.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(p.x, wallHeight + 0.02 * s, p.z), q, new THREE.Vector3(1, 0.8 + rand() * 0.6, 1));
    capMesh.setMatrixAt(i, m);
  });
  for (const mesh of [wallMesh, capMesh]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // On top of the wall: street lamps on the corners (they light the square),
  // little pines in planters in the middle of each side.
  const W = grid.width - 1;
  const H = grid.height - 1;
  const mx = Math.floor(W / 2);
  const my = Math.floor(H / 2);
  const onWall = (cx, cy, make) => {
    if (grid.get(cx, cy) !== tiles.WALL) return;
    const p = grid.toWorld(cx, cy);
    const obj = make();
    obj.position.set(p.x, wallHeight + 0.08 * s, p.z);
    group.add(obj);
  };
  for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
    onWall(cx, cy, () => {
      const l = lantern(s);
      // A warm pool of light on the square around each lamp.
      const glow = new THREE.PointLight(colors.lantern, 3, 4.2 * s, 1.3);
      glow.position.set(0, 1.35 * s, 0);
      l.add(glow);
      return l;
    });
  }
  for (const [cx, cy] of [[mx, 0], [mx, H], [0, my], [W, my]]) onWall(cx, cy, () => pineInPlanter(s));

  group.add(snowDrifts(grid, rand));

  // Christmas tree: green cone on a short trunk.
  for (const c of grid.findAll(tiles.TREE)) {
    const p = grid.toWorld(c.x, c.y);
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1 * s, 0.12 * s, 0.3 * s, 8),
      new THREE.MeshStandardMaterial({ color: colors.treeTrunk }),
    );
    trunk.position.y = 0.15 * s;
    // Main cone (TreeView hangs the garland on it) plus wider tiers of
    // branches that share its material, so the whole tree glows together.
    const needles = new THREE.MeshStandardMaterial({ color: colors.tree, roughness: 0.7, flatShading: true });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45 * s, 1.5 * s, 12), needles);
    cone.position.y = 0.3 * s + 0.75 * s;
    tree.add(trunk, cone);
    for (const [r, h, y] of [[0.56, 0.6, 0.55], [0.46, 0.55, 0.92], [0.34, 0.5, 1.26], [0.22, 0.42, 1.56]]) {
      const tier = new THREE.Mesh(new THREE.ConeGeometry(r * s, h * s, 12), needles);
      tier.position.y = y * s;
      const snowTip = new THREE.Mesh(new THREE.ConeGeometry(r * 0.5 * s, h * 0.28 * s, 12), new THREE.MeshStandardMaterial({ color: colors.snow, roughness: 1 }));
      snowTip.position.y = (y + h * 0.36) * s;
      tree.add(tier, snowTip);
    }
    tree.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    tree.position.set(p.x, 0, p.z);
    tree.name = 'tree';
    group.add(tree);
  }

  // Nest: dark half-dome.
  for (const c of grid.findAll(tiles.NEST)) {
    const p = grid.toWorld(c.x, c.y);
    const nest = new THREE.Mesh(
      new THREE.SphereGeometry(0.42 * s, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: colors.nest, roughness: 1 }),
    );
    nest.position.set(p.x, 0, p.z);
    nest.castShadow = true;
    nest.name = 'nest';
    group.add(nest);
  }

  return group;
}
