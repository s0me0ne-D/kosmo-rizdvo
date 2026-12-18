import * as THREE from 'three';
import { glowTexture } from './parts.js';

const MAX = 220;

/**
 * Magic dust left behind a flying sleigh or reindeer: world-space points that
 * drift, twinkle and fade. Lives in the scene, not in the hero, so it stays
 * behind as the hero flies on.
 */
export class Sparkles {
  constructor(parent, size = 0.09) {
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.max = new Float32Array(MAX);
    this.base = new Float32Array(MAX * 3);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        size,
        map: glowTexture(),
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    );
    this.points.frustumCulled = false;
    parent.add(this.points);
    this.carry = 0;
    this.tmp = new THREE.Color();
  }

  /** Emits `rate` particles per second at `at` (world), split between frames. */
  emit(at, vel, rate, dt, color, spread = 0.04) {
    this.carry += rate * dt;
    while (this.carry >= 1) {
      this.carry -= 1;
      const i = this.next;
      this.next = (this.next + 1) % MAX;
      this.pos[i * 3] = at.x + (Math.random() - 0.5) * spread;
      this.pos[i * 3 + 1] = at.y + (Math.random() - 0.5) * spread;
      this.pos[i * 3 + 2] = at.z + (Math.random() - 0.5) * spread;
      this.vel[i * 3] = vel.x + (Math.random() - 0.5) * 0.25;
      this.vel[i * 3 + 1] = vel.y + (Math.random() - 0.2) * 0.2;
      this.vel[i * 3 + 2] = vel.z + (Math.random() - 0.5) * 0.25;
      this.max[i] = this.life[i] = 0.6 + Math.random() * 0.7;
      // Mostly the given colour, now and then a white glint.
      this.tmp.set(Math.random() < 0.25 ? 0xffffff : color);
      this.base[i * 3] = this.tmp.r;
      this.base[i * 3 + 1] = this.tmp.g;
      this.base[i * 3 + 2] = this.tmp.b;
    }
  }

  update(dt, t) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) {
        this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 0;
        continue;
      }
      this.life[i] -= dt;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
      this.vel[i * 3 + 1] -= 0.35 * dt; // dust settles slowly
      const f = Math.max(0, this.life[i] / this.max[i]);
      const twinkle = 0.55 + 0.45 * Math.sin(t * 25 + i * 1.7);
      const k = f * f * twinkle;
      this.col[i * 3] = this.base[i * 3] * k;
      this.col[i * 3 + 1] = this.base[i * 3 + 1] * k;
      this.col[i * 3 + 2] = this.base[i * 3 + 2] * k;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  set visible(v) {
    this.points.visible = v;
  }

  dispose() {
    this.points.parent?.remove(this.points);
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
