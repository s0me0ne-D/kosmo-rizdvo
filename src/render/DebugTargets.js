import * as THREE from 'three';
import { SCARF } from './EnemyView.js';

/** DEV only: flat rings on the cells each enemy is aiming at (toggle with G). */
export class DebugTargets {
  constructor(scene, grid) {
    this.scene = scene;
    this.grid = grid;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.rings = new Map();
    scene.add(this.group);
  }

  toggle() {
    this.group.visible = !this.group.visible;
  }

  dispose() {
    this.scene.remove(this.group);
  }

  render(enemies) {
    if (!this.group.visible) return;
    enemies.forEach((e, i) => {
      let ring = this.rings.get(i);
      if (!ring) {
        ring = new THREE.Mesh(
          new THREE.RingGeometry(0.25, 0.4, 24),
          new THREE.MeshBasicMaterial({ color: SCARF[e.type], side: THREE.DoubleSide, depthTest: false }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.renderOrder = 10;
        this.rings.set(i, ring);
        this.group.add(ring);
      }
      ring.visible = !!e.target && !e.inNest;
      if (e.target) {
        const p = this.grid.toWorld(e.target.x, e.target.y);
        ring.position.set(p.x, 0.03 + i * 0.01, p.z);
      }
    });
  }
}
