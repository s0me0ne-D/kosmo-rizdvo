import * as THREE from 'three';
import { CONFIG } from '../config.js';

const SIZE = 400; // world units: far bigger than any view, so the snow reaches every edge
export const TILE = 8; // world units covered by one snow texture tile

/** Soft, slightly uneven snow surface with a few sparkles; tiles across the field. */
/** The snow surface tile as a canvas (also used for the info page's snow). */
export function snowCanvas() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4f8ff';
  ctx.fillRect(0, 0, size, size);
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Gentle blue-grey hollows.
  for (let i = 0; i < 26; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 20 + rand() * 50;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(190, 205, 235, 0.35)');
    g.addColorStop(1, 'rgba(190, 205, 235, 0)');
    ctx.fillStyle = g;
    // Draw with wrap-around so the tile has no seams.
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.restore();
    }
  }
  // Tiny sparkles.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 60; i++) ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
  return c;
}

function snowTexture() {
  const t = new THREE.CanvasTexture(snowCanvas());
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(SIZE / TILE, SIZE / TILE);
  t.anisotropy = 4;
  return t;
}

/**
 * Snow that covers the whole ground around the square, so there is no empty
 * space anywhere on screen. It stays in place between levels.
 */
export class SnowField {
  constructor(scene) {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(SIZE, SIZE),
      new THREE.MeshStandardMaterial({ map: snowTexture(), color: CONFIG.colors.snowShade, roughness: 1 }),
    );
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = -0.03;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'snowField';
    scene.add(this.mesh);
  }
}
