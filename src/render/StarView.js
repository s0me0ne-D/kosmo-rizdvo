import * as THREE from 'three';
import { CONFIG } from '../config.js';

/** Five-pointed star shape for ExtrudeGeometry. */
function starShape(outer, inner) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/**
 * The power-up star: a golden extruded star that spins, bobs and glows,
 * and blinks during its last seconds. Display only.
 */
export class StarView {
  constructor(scene, grid, powerUps) {
    this.grid = grid;
    this.powerUps = powerUps;
    const s = grid.cellSize;
    const geo = new THREE.ExtrudeGeometry(starShape(0.3 * s, 0.13 * s), {
      depth: 0.08 * s,
      bevelEnabled: true,
      bevelThickness: 0.03 * s,
      bevelSize: 0.02 * s,
      bevelSegments: 2,
    });
    geo.center();
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffb300, emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.3 }),
    );
    this.mesh.castShadow = true;
    this.light = new THREE.PointLight(0xffc94a, 3, 3, 1.5);
    this.root = new THREE.Group();
    this.root.add(this.mesh);
    // The light stays in the scene and is only dimmed: hiding it would change the
    // number of lights, and three.js would recompile every material (a freeze).
    this.light.intensity = 0;
    scene.add(this.light);
    this.root.visible = false;
    this.time = 0;
    this.shown = true;
    scene.add(this.root);
  }

  set visible(v) {
    this.shown = v;
  }

  dispose(scene) {
    scene.remove(this.root);
    scene.remove(this.light);
  }

  render(dt) {
    this.time += dt;
    const star = this.powerUps.star;
    if (!star || !this.shown) {
      this.root.visible = false;
      this.light.intensity = 0;
      return;
    }
    const blinking = star.ttl < CONFIG.powerUps.starBlinkTime;
    this.root.visible = blinking ? Math.floor(this.time * 8) % 2 === 0 : true;
    const p = this.grid.toWorld(star.x, star.y);
    this.root.position.set(p.x, 0.55 + Math.sin(this.time * 3) * 0.08, p.z);
    this.mesh.rotation.y += dt * 2.2;
    this.light.position.copy(this.root.position);
    this.light.intensity = this.root.visible ? 2.5 + Math.sin(this.time * 6) * 0.8 : 0;
  }
}
