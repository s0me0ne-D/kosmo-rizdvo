import * as THREE from 'three';

const COUNT = 2500;
const FLAKE_PX = 7;

/** Soft round sprite drawn once on a canvas. */
function makeFlakeTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Slowly falling snow on THREE.Points. Flakes that reach the ground
 * reappear at the top at a new random spot.
 */
export class Snow {
  constructor(scene) {
    // Snowing volume, centred on the board; resized by fit() to cover the view.
    this.area = 26;
    this.top = 14;
    // Flakes land on the snow field around the square.
    this.bottom = 0;
    this.positions = new Float32Array(COUNT * 3);
    this.speeds = new Float32Array(COUNT);
    this.phases = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      this.#respawn(i, this.bottom + Math.random() * (this.top - this.bottom));
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.material = new THREE.PointsMaterial({
      size: FLAKE_PX,
      sizeAttenuation: false, // orthographic camera: size in pixels
      map: makeFlakeTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
      fog: false,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.time = 0;
  }

  #respawn(i, y) {
    const p = this.positions;
    p[i * 3] = (Math.random() - 0.5) * this.area;
    p[i * 3 + 1] = y;
    p[i * 3 + 2] = (Math.random() - 0.5) * this.area;
    this.speeds[i] = 0.6 + Math.random() * 0.9;
    this.phases[i] = Math.random() * Math.PI * 2;
  }

  /** Make the snowing volume big enough for the visible area (portrait screens are tall). */
  fit(viewRadius, pixelRatio) {
    this.area = Math.max(26, viewRadius * 2.4);
    this.top = Math.max(14, viewRadius * 1.6);
    this.bottom = 0; // flakes land on the snow field
    this.material.size = FLAKE_PX * pixelRatio;
  }

  update(dt) {
    this.time += dt;
    const p = this.positions;
    for (let i = 0; i < COUNT; i++) {
      const k = i * 3;
      p[k + 1] -= this.speeds[i] * dt;
      // Gentle side-to-side drift.
      p[k] += Math.sin(this.time * 0.8 + this.phases[i]) * 0.25 * dt;
      if (p[k + 1] < this.bottom) this.#respawn(i, this.top);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
