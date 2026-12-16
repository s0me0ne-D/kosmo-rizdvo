import * as THREE from 'three';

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
export function furShells(geometry, { layers = 22, length, root, tip, repeat, droop = 0.3 }) {
  const g = new THREE.Group();
  g.userData.mats = [];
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
    mat.userData.h = h;
    g.userData.mats.push(mat);
    g.add(new THREE.Mesh(shell, mat));
  }
  return g;
}


/** Recolour shell fur made by furShells (e.g. Svarliuk turning blue). */
export function setFurColors(fur, root, tip) {
  const r = new THREE.Color(root);
  const t = new THREE.Color(tip);
  for (const m of fur.userData.mats) {
    const h = m.userData.h;
    m.color.copy(r).lerp(t, Math.pow(h, 0.8));
    m.emissive.copy(r).lerp(t, h);
  }
}
