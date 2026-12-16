import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const RIBBON_COLORS = [0xffd76a, 0xf3f1ea]; // gold or white ribbon

/** Ribbon colour that contrasts with a gift's wrapping. */
export function ribbonColor(boxColor) {
  return boxColor === 0xffc94a ? RIBBON_COLORS[1] : RIBBON_COLORS[0];
}

/** Wrapped box, centred on the origin. */
export function giftBoxGeometry(size) {
  return new THREE.BoxGeometry(size, size * 0.85, size);
}

/** Two crossing ribbon bands and a bow on top, as one geometry. */
export function giftRibbonGeometry(size) {
  const h = size * 0.85;
  const band = size * 0.2;
  const a = new THREE.BoxGeometry(size * 1.04, h * 1.04, band);
  const b = new THREE.BoxGeometry(band, h * 1.04, size * 1.04);
  const loops = [-1, 1].map((side) => {
    const loop = new THREE.TorusGeometry(size * 0.16, size * 0.05, 6, 12);
    loop.rotateY(Math.PI / 2);
    loop.rotateZ(side * 0.7);
    loop.translate(side * size * 0.12, h / 2 + size * 0.12, 0);
    return loop;
  });
  return mergeGeometries([a, b, ...loops]);
}

/** A single gift as a Group (for flying gifts and the pile under the tree). */
export function giftMesh(color, size) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(giftBoxGeometry(size), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
  const ribbon = new THREE.Mesh(
    giftRibbonGeometry(size),
    new THREE.MeshStandardMaterial({ color: ribbonColor(color), roughness: 0.3, metalness: 0.2 }),
  );
  box.castShadow = ribbon.castShadow = true;
  g.add(box, ribbon);
  return g;
}
