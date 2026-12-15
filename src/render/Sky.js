import * as THREE from 'three';

const COUNT = 1500;

/**
 * Starry sky: points on a large sphere around the board. Only the half of the
 * sphere behind the board (as seen from the camera) gets stars, so none of
 * them are drawn in front of the scene with the orthographic camera.
 */
export class Sky {
  constructor(scene, viewDir) {
    const pos = new Float32Array(COUNT * 3);
    const col = new Float32Array(COUNT * 3);
    const v = new THREE.Vector3();
    const tints = [new THREE.Color(0xffffff), new THREE.Color(0xcfe0ff), new THREE.Color(0xfff0c8)];
    for (let i = 0; i < COUNT; i++) {
      // Uniform direction, flipped to the far side of the board.
      v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      if (v.dot(viewDir) > 0) v.negate();
      pos.set([v.x, v.y, v.z], i * 3);
      const c = tints[i % tints.length];
      const b = 0.5 + Math.random() * 0.5;
      col.set([c.r * b, c.g * b, c.b * b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.material = new THREE.PointsMaterial({
      size: 1.5,
      sizeAttenuation: false,
      vertexColors: true,
      fog: false,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = -1;
    scene.add(this.points);
  }

  /** Scale the sphere so its far half covers the whole view. */
  fit(viewRadius, pixelRatio) {
    this.points.scale.setScalar(viewRadius * 1.6);
    this.material.size = 1.5 * pixelRatio;
  }

  update(dt) {
    this.points.rotation.y += dt * 0.004;
  }
}
