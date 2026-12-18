import * as THREE from 'three';

/** Canvas → colour texture. */
export function canvasTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Ellipsoid geometry with the size baked in (so shell fur grows evenly). */
export function ellipsoid(rx, ry, rz, x = 0, y = 0, z = 0, w = 28, h = 18) {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  g.translate(x, y, z);
  return g;
}

/**
 * Tube along `curve` whose radius goes from r0 to r1 (antlers, horns, curls).
 * `ease` shapes the taper.
 */
export function taperedTube(curve, r0, r1, segments = 24, radial = 8, ease = (t) => t) {
  const g = new THREE.TubeGeometry(curve, segments, 1, radial, false);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, c);
    const r = r0 + (r1 - r0) * ease(t);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

/**
 * A soft cone that bends backwards along its length (a Santa hat, an ear).
 * Base at the origin, growing up +Y and drooping towards −Z by `bend` radians at the tip.
 */
export function bentCone(r0, height, bend, radial = 20, rings = 16) {
  const pts = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    pts.push(new THREE.Vector2(Math.max(0.0001, r0 * Math.pow(1 - t, 0.85)), t * height));
  }
  const g = new THREE.LatheGeometry(pts, radial);
  // Spine: integrate the heading angle along the length.
  const steps = 64;
  const spine = [{ y: 0, z: 0, a: 0 }];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const a = bend * Math.pow(t, 1.6);
    const prev = spine[i - 1];
    const d = height / steps;
    spine.push({ y: prev.y + Math.cos(a) * d, z: prev.z - Math.sin(a) * d, a });
  }
  const p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k);
    const t = Math.min(1, p.getY(k) / height);
    const zl = p.getZ(k);
    const s = spine[Math.round(t * steps)];
    p.setXYZ(k, x, s.y + Math.sin(s.a) * zl, s.z + Math.cos(s.a) * zl);
  }
  g.computeVertexNormals();
  return g;
}

/** Fabric texture: soft noise for velvet, burlap or felt. */
export function noiseCanvas(base, amount = 18, size = 128, weave = 0) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  const img = g.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      let n = (Math.random() - 0.5) * amount;
      if (weave) n += ((x % 4 < 2) !== (y % 4 < 2) ? 1 : -1) * weave;
      img.data[i] += n;
      img.data[i + 1] += n;
      img.data[i + 2] += n;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Round soft spot for glows and sparkles. */
let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,0.7)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

/** Additive glow sprite (a lamp, a shining nose). */
export function glowSprite(color, size) {
  const m = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  m.scale.setScalar(size);
  return m;
}
