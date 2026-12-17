import * as THREE from 'three';

export const MAX_DEPTH = 0.32; // how deep the snow can melt (world units)
// Vertex colours multiply the bluish snow picture, so they go above 1 in red
// and green to come out as a light lemon on screen instead of a murky green.
const WET = new THREE.Color(1.22, 1.12, 0.62); // pale lemon tint of the melted snow
const DEEP = new THREE.Color(1.3, 1.16, 0.5); // a touch more lemon at the bottom, never dark
const STEAM = 40;

/** Soft white puff for the steam. */
function puffTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft round fade, so the patch blends into the snow field around it. */
function fadeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 20, 32, 32, 32);
  g.addColorStop(0, '#fff');
  g.addColorStop(1, '#000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/**
 * A patch of soft snow (a dense grid) that can melt: warm water makes a
 * hollow with soft edges, the snow there turns wet and yellow, whatever is
 * written on it washes out, and a little steam rises while it is warm.
 * `map` is the picture of the snow surface (with the text on it).
 */
export class MeltSnow {
  constructor(width, depth, map, { cellSize }) {
    this.width = width;
    this.depth = depth;
    this.segX = Math.max(8, Math.round(width / cellSize));
    this.segY = Math.max(8, Math.round(depth / cellSize));
    const geo = new THREE.PlaneGeometry(width, depth, this.segX, this.segY);
    const n = geo.attributes.position.count;
    this.melt = new Float32Array(n); // 0 = fresh snow, 1 = melted through
    this.colors = new Float32Array(n * 3).fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ map, alphaMap: fadeTexture(), vertexColors: true, roughness: 1, transparent: true }),
    );
    this.mesh.receiveShadow = true;
    this.dirty = false;
    this.normalTimer = 0;

    // Steam puffs.
    this.steam = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(STEAM * 3), 3)),
      new THREE.PointsMaterial({ map: puffTexture(), size: 28, sizeAttenuation: false, transparent: true, opacity: 0.3, depthWrite: false, fog: false }),
    );
    this.steam.frustumCulled = false;
    this.puffs = Array.from({ length: STEAM }, () => ({ life: 0, x: 0, y: -99, z: 0, vx: 0, vz: 0 }));
    this.heat = 0; // seconds of steam left
    this.hot = new THREE.Vector3();
  }

  /** Melt the snow around a world point; `amount` = how much heat arrives this frame. */
  meltAt(world, amount, radius) {
    const local = this.mesh.worldToLocal(world.clone());
    const pos = this.mesh.geometry.attributes.position;
    const cw = this.width / this.segX;
    const ch = this.depth / this.segY;
    const reach = radius * 2.5;
    const c0 = Math.max(0, Math.floor((local.x - reach + this.width / 2) / cw));
    const c1 = Math.min(this.segX, Math.ceil((local.x + reach + this.width / 2) / cw));
    const r0 = Math.max(0, Math.floor((this.depth / 2 - local.y - reach) / ch));
    const r1 = Math.min(this.segY, Math.ceil((this.depth / 2 - local.y + reach) / ch));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * (this.segX + 1) + c;
        const dx = pos.getX(i) - local.x;
        const dy = pos.getY(i) - local.y;
        const d2 = (dx * dx + dy * dy) / (radius * radius);
        if (d2 > 6.25) continue;
        // Gaussian heat; already wet snow melts faster, so the hole spreads unevenly.
        const wobble = 0.85 + 0.3 * Math.sin(pos.getX(i) * 2.1 + pos.getY(i) * 1.7) * Math.sin(pos.getY(i) * 2.9 - pos.getX(i) * 1.3);
        const m = Math.min(1, this.melt[i] + amount * Math.exp(-d2) * wobble * (1 + this.melt[i]));
        this.melt[i] = m;
        pos.setZ(i, -MAX_DEPTH * (1 - Math.pow(1 - m, 2))); // soft rim, deeper middle
        // Colour: snow -> wet yellow -> darker wet bottom.
        const t = THREE.MathUtils.smoothstep(m, 0, 0.6);
        const col = new THREE.Color(1, 1, 1).lerp(WET, t).lerp(DEEP, THREE.MathUtils.smoothstep(m, 0.5, 1));
        this.colors.set([col.r, col.g, col.b], i * 3);
      }
    }
    pos.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
    this.dirty = true;
    this.heat = 2.5;
    this.hot.copy(world);
  }

  /** How melted the snow is at a world point (0 = fresh, 1 = through). */
  meltValue(world) {
    const local = this.mesh.worldToLocal(world.clone());
    const c = Math.round(((local.x + this.width / 2) / this.width) * this.segX);
    const r = Math.round(((this.depth / 2 - local.y) / this.depth) * this.segY);
    if (c < 0 || r < 0 || c > this.segX || r > this.segY) return 0;
    return this.melt[r * (this.segX + 1) + c];
  }

  update(dt) {
    // Normals make the hollow catch the light; recompute a few times a second at most.
    this.normalTimer -= dt;
    if (this.dirty && this.normalTimer <= 0) {
      this.mesh.geometry.computeVertexNormals();
      this.dirty = false;
      this.normalTimer = 0.08;
    }
    // Steam: puffs rise from the warm spot, drift and fade.
    this.heat = Math.max(0, this.heat - dt);
    const arr = this.steam.geometry.attributes.position.array;
    for (let i = 0; i < STEAM; i++) {
      const p = this.puffs[i];
      p.life -= dt;
      if (p.life <= 0 && this.heat > 0 && Math.random() < dt * 5) {
        p.life = 1.4 + Math.random() * 0.8;
        p.x = this.hot.x + (Math.random() - 0.5) * 0.4;
        p.y = this.hot.y;
        p.z = this.hot.z + (Math.random() - 0.5) * 0.4;
        p.vx = (Math.random() - 0.5) * 0.25;
        p.vz = (Math.random() - 0.5) * 0.25;
      }
      if (p.life > 0) {
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.y += 0.7 * dt;
      } else p.y = -99; // hidden under the snow
      arr.set([p.x, p.y, p.z], i * 3);
    }
    this.steam.geometry.attributes.position.needsUpdate = true;
  }
}
