import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { makeAstronaut } from '../Astronaut.js';

const { colors } = CONFIG;

/**
 * Rocket with a cosmonaut riding it, nose towards +Z. Sizes are in cells (`s`).
 * Returns { model, launcher, update(t, dt, { moving, turbo }) }.
 */
export function makeRocketHero(s) {
  const model = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: colors.rocketBody, roughness: 0.4, metalness: 0.2 });
  const red = new THREE.MeshStandardMaterial({ color: colors.rocketAccent, roughness: 0.5 });

  // The rocket lies horizontally, nose towards +Z.
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * s, 0.2 * s, 0.5 * s, 14), white);
  hull.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.17 * s, 0.3 * s, 14), red);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 0.4 * s;
  const window_ = new THREE.Mesh(
    new THREE.SphereGeometry(0.08 * s, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0x7fd3ff, emissive: 0x1a5a8a, roughness: 0.1 }),
  );
  window_.position.set(0, 0.11 * s, 0.2 * s);

  const finGeo = new THREE.BoxGeometry(0.03 * s, 0.22 * s, 0.18 * s);
  // No fin points straight up, so the cosmonaut's back (and the logo) stays in view.
  const fins = [Math.PI / 3, Math.PI, -Math.PI / 3].map((a) => {
    const fin = new THREE.Mesh(finGeo, red);
    const pivot = new THREE.Group();
    fin.position.y = 0.2 * s;
    pivot.add(fin);
    pivot.rotation.z = a;
    pivot.position.z = -0.2 * s;
    return pivot;
  });

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.12 * s, 0.35 * s, 10),
    new THREE.MeshBasicMaterial({ color: colors.rocketFlame, transparent: true, opacity: 0.9 }),
  );
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -0.4 * s;
  const flameZ = flame.position.z;

  // The cosmonaut rides astride, with the team logo on his backpack.
  const astronaut = makeAstronaut(s);
  astronaut.position.z = -0.02 * s;
  astronaut.scale.setScalar(1.15);
  model.add(hull, nose, window_, ...fins, flame, astronaut);
  // The flame's glow on the snow; the view owns the real light (see PlayerView).
  const light = { anchor: new THREE.Object3D(), color: colors.rocketFlame, intensity: 0.4, distance: 1.2 * s };
  light.anchor.position.z = -0.5 * s;
  model.add(light.anchor);
  model.traverse((o) => {
    if (o.isMesh && o !== flame) o.castShadow = true;
  });

  return {
    model,
    launcher: new THREE.Vector3(0.21 * s, 0.02 * s, 0.04 * s),
    light,
    update(t, dt, { moving, turbo }) {
      const thrust = (moving ? 1 : 0.45) * (turbo ? 1.9 : 1);
      flame.scale.set(turbo ? 1.3 : 1, thrust * (0.85 + Math.random() * 0.3), turbo ? 1.3 : 1);
      flame.position.z = flameZ - (turbo ? 0.1 : 0);
      flame.material.color.setHex(turbo ? 0x6fd3ff : colors.rocketFlame);
      light.color = turbo ? 0x6fd3ff : colors.rocketFlame;
      light.intensity = 0.25 + thrust * 0.2;
      astronaut.userData.animate(t, moving);
    },
  };
}
