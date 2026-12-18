import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { furShells } from '../Fur.js';
import { ellipsoid, taperedTube, glowSprite } from './parts.js';

// Coat colours of a real reindeer: dark brown back, greyish-cream neck mane and
// belly, pale "socks" just above the big dark hooves.
const BROWN_ROOT = 0x3a2616;
const BROWN_TIP = 0x8c6a48;
const CREAM_ROOT = 0x9c8a72;
const CREAM_TIP = 0xf0e6d2;
const NOSE = 0xff1f2a;

/**
 * Rudolph the red-nosed reindeer, flying at a gallop, nose towards +Z.
 * Sizes are in cells (`s`).
 */
export function makeReindeerHero(s) {
  const model = new THREE.Group();
  const rig = new THREE.Group();
  rig.scale.setScalar(s);
  rig.position.y = 0.02 * s;
  model.add(rig);

  const coreMat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 1, emissive: color, emissiveIntensity: 0.1 });
  const brownCore = coreMat(0x4a321e);
  const creamCore = coreMat(0xb8a68c);
  const fur = (geo, { length, repeat, layers = 12, root = BROWN_ROOT, tip = BROWN_TIP, droop = 0.3, core = brownCore }) => {
    const m = new THREE.Mesh(geo, core);
    m.add(furShells(geo, { layers, length, root, tip, repeat, droop }));
    return m;
  };

  // ---------- Body ----------
  const body = new THREE.Group();
  rig.add(body);
  const torso = mergeGeometries([
    ellipsoid(0.11, 0.12, 0.19, 0, 0, -0.01, 32, 20), // barrel
    ellipsoid(0.108, 0.135, 0.12, 0, 0.015, 0.11, 28, 18), // deep chest, high withers
    ellipsoid(0.105, 0.115, 0.11, 0, 0.02, -0.14, 28, 18), // rump
  ]);
  body.add(fur(torso, { length: 0.014, repeat: [14, 10] }));
  // Pale belly.
  body.add(fur(ellipsoid(0.075, 0.055, 0.16, 0, -0.075, 0.0), { length: 0.012, repeat: [10, 8], root: CREAM_ROOT, tip: CREAM_TIP, core: creamCore, layers: 10 }));
  // White rump patch with a short upturned tail.
  body.add(fur(ellipsoid(0.05, 0.055, 0.03, 0, 0.035, -0.235), { length: 0.012, repeat: [6, 6], root: CREAM_ROOT, tip: 0xffffff, core: creamCore, layers: 9 }));
  const tail = fur(new THREE.ConeGeometry(0.025, 0.06, 10).rotateX(-2.4).translate(0, 0.075, -0.255), { length: 0.012, repeat: [3, 3], root: CREAM_ROOT, tip: 0xffffff, core: creamCore, layers: 9 });
  body.add(tail);

  // Neck rises forward from the chest, with the shaggy cream mane hanging under it.
  const neck = new THREE.Group();
  neck.position.set(0, 0.08, 0.15);
  body.add(neck);
  const neckGeo = new THREE.CapsuleGeometry(0.06, 0.17, 8, 20);
  neckGeo.rotateX(0.75);
  neckGeo.translate(0, 0.08, 0.06);
  neck.add(fur(neckGeo, { length: 0.014, repeat: [10, 8] }));
  const mane = fur(ellipsoid(0.07, 0.11, 0.075, 0, 0.0, 0.09), { length: 0.034, repeat: [9, 9], root: CREAM_ROOT, tip: CREAM_TIP, core: creamCore, layers: 14, droop: 1.1 });
  neck.add(mane);

  // Red leather collar with brass bells.
  const leather = new THREE.MeshStandardMaterial({ color: 0xa3141e, roughness: 0.45 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xe8b84a, metalness: 0.95, roughness: 0.2 });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.012, 10, 30), leather);
  collar.position.set(0, 0.06, 0.045);
  collar.rotation.x = 0.75 - Math.PI / 2;
  collar.scale.set(1, 1.08, 1);
  neck.add(collar);
  const bells = [];
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.45;
    const bell = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), brass);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.002, 0.004), new THREE.MeshStandardMaterial({ color: 0x2a1a08 }));
    slot.position.y = -0.004;
    bell.add(ball, slot);
    // Round the front and sides of the collar.
    const local = new THREE.Vector3(Math.sin(a) * 0.09, -Math.cos(a) * 0.09, 0);
    local.applyEuler(collar.rotation).add(collar.position);
    bell.position.copy(local);
    neck.add(bell);
    bells.push(bell);
  }

  // ---------- Head ----------
  const head = new THREE.Group();
  head.position.set(0, 0.2, 0.15);
  neck.add(head);
  const skull = mergeGeometries([
    ellipsoid(0.055, 0.058, 0.068, 0, 0, 0, 24, 16),
    // Long, broad muzzle tapering to the nose.
    ellipsoid(0.04, 0.038, 0.075, 0, -0.022, 0.07, 22, 14),
  ]);
  head.add(fur(skull, { length: 0.007, repeat: [10, 8], layers: 9, droop: 0.1 }));
  // Lighter muzzle and chin.
  head.add(fur(ellipsoid(0.036, 0.02, 0.06, 0, -0.045, 0.07), { length: 0.006, repeat: [6, 4], root: CREAM_ROOT, tip: 0xd9cbb2, core: creamCore, layers: 7, droop: 0 }));
  // The famous nose: glossy, glowing red, with a halo.
  const noseMat = new THREE.MeshPhysicalMaterial({ color: NOSE, emissive: NOSE, emissiveIntensity: 1.6, roughness: 0.15, clearcoat: 1 });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 14), noseMat);
  nose.position.set(0, -0.018, 0.145);
  head.add(nose);
  const halo = glowSprite(0xff3a3a, 0.16);
  halo.position.copy(nose.position).add(new THREE.Vector3(0, 0, 0.01));
  head.add(halo);
  // Where the red light shines from; the view owns the real light (see PlayerView).
  const noseLight = { anchor: new THREE.Object3D(), color: 0xff2a2a, intensity: 0.35, distance: 0.9 * s };
  noseLight.anchor.position.copy(nose.position);
  head.add(noseLight.anchor);
  const darkGloss = new THREE.MeshPhysicalMaterial({ color: 0x0a0605, roughness: 0.05, clearcoat: 1 });
  for (const side of [-1, 1]) {
    // Big dark eyes with a catch-light.
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 14, 10), darkGloss);
    eye.position.set(side * 0.044, 0.012, 0.035);
    eye.scale.set(0.8, 1, 1);
    head.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(side * 0.051, 0.017, 0.042);
    head.add(glint);
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0028, 6, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.8 }));
    lid.position.set(side * 0.046, 0.014, 0.036);
    lid.rotation.y = side * 1.1;
    head.add(lid);
    // Nostrils.
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 4), new THREE.MeshBasicMaterial({ color: 0x400608 }));
    nostril.position.set(side * 0.012, -0.03, 0.166);
    head.add(nostril);
  }

  // Ears: leaf-shaped, furry, flicking now and then.
  const ears = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.042, 0.04, -0.03);
    pivot.rotation.set(-0.3, 0, -side * 1.05);
    head.add(pivot);
    const earGeo = ellipsoid(0.018, 0.045, 0.009, 0, 0.04, 0, 14, 10);
    pivot.add(fur(earGeo, { length: 0.006, repeat: [3, 5], layers: 7, droop: 0 }));
    const inner = new THREE.Mesh(ellipsoid(0.011, 0.032, 0.003, 0, 0.04, 0.007), new THREE.MeshStandardMaterial({ color: 0xc9a08a, roughness: 1 }));
    pivot.add(inner);
    ears.push(pivot);
  }

  // Antlers: velvet-covered beams sweeping back and up, with forward tines and
  // the flat "shovel" brow tine reindeer have over the face.
  const velvet = new THREE.MeshPhysicalMaterial({ color: 0x4e3a28, roughness: 0.95, sheen: 0.6, sheenColor: 0x9c8064, sheenRoughness: 0.7 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xe0d2b8, roughness: 0.6 });
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const side of [-1, 1]) {
    const antler = new THREE.Group();
    antler.position.set(side * 0.026, 0.05, -0.02);
    antler.scale.setScalar(0.72);
    head.add(antler);
    const beam = new THREE.CatmullRomCurve3([v(0, 0, 0), v(side * 0.04, 0.07, -0.035), v(side * 0.1, 0.15, -0.06), v(side * 0.135, 0.24, -0.04), v(side * 0.12, 0.31, 0.01), v(side * 0.09, 0.35, 0.05)]);
    antler.add(new THREE.Mesh(taperedTube(beam, 0.013, 0.004, 36, 8), velvet));
    const tines = [
      // [t on the beam, direction, length]
      [0.42, v(side * 0.02, 0.07, 0.07), 1],
      [0.6, v(side * 0.04, 0.08, 0.06), 0.9],
      [0.78, v(side * -0.01, 0.07, 0.065), 0.8],
      [0.9, v(side * 0.03, 0.05, 0.03), 0.6],
    ];
    for (const [t, dir, len] of tines) {
      const a = beam.getPointAt(t);
      const mid = a.clone().add(dir.clone().multiplyScalar(0.5 * len)).add(v(0, 0.01, 0));
      const end = a.clone().add(dir.clone().multiplyScalar(len));
      const curve = new THREE.CatmullRomCurve3([a, mid, end]);
      antler.add(new THREE.Mesh(taperedTube(curve, 0.0075, 0.0025, 14, 7), velvet));
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 6, 4), tipMat);
      cap.position.copy(end);
      antler.add(cap);
    }
    // Shovel: a flattened tine reaching forward over the forehead (only on one side, as on real bulls).
    if (side < 0) {
      const a = beam.getPointAt(0.12);
      const curve = new THREE.CatmullRomCurve3([a, v(side * 0.01, 0.06, 0.05), v(side * 0.0, 0.05, 0.1)]);
      const shovel = new THREE.Mesh(taperedTube(curve, 0.008, 0.014, 14, 8), velvet);
      shovel.scale.set(0.45, 1, 1);
      antler.add(shovel);
    }
  }

  // ---------- Legs ----------
  const hoofMat = new THREE.MeshPhysicalMaterial({ color: 0x1c1410, roughness: 0.35, clearcoat: 0.6 });
  const shin = new THREE.MeshStandardMaterial({ color: 0x4d3522, roughness: 0.9 });
  const legs = [];
  const hooves = [];
  const legDefs = [
    { x: -0.066, y: -0.06, z: 0.12, front: true },
    { x: 0.066, y: -0.06, z: 0.12, front: true },
    { x: -0.068, y: -0.04, z: -0.15, front: false },
    { x: 0.068, y: -0.04, z: -0.15, front: false },
  ];
  for (const d of legDefs) {
    const hip = new THREE.Group();
    hip.position.set(d.x, d.y, d.z);
    body.add(hip);
    // Upper leg: thick and furry, blending into the body.
    const upperGeo = new THREE.CapsuleGeometry(d.front ? 0.034 : 0.042, 0.11, 6, 14);
    upperGeo.translate(0, -0.07, 0);
    hip.add(fur(upperGeo, { length: 0.01, repeat: [4, 6], layers: 9 }));
    const knee = new THREE.Group();
    knee.position.y = -0.15;
    hip.add(knee);
    const lowerGeo = new THREE.CylinderGeometry(0.017, 0.013, 0.14, 10);
    lowerGeo.translate(0, -0.07, 0);
    knee.add(new THREE.Mesh(lowerGeo, shin));
    // Pale sock above the hoof.
    knee.add(fur(new THREE.CylinderGeometry(0.018, 0.021, 0.04, 10).translate(0, -0.13, 0), { length: 0.008, repeat: [3, 2], root: CREAM_ROOT, tip: 0xfaf4e8, core: creamCore, layers: 7, droop: 0.2 }));
    const fetlock = new THREE.Group();
    fetlock.position.y = -0.155;
    knee.add(fetlock);
    // The broad, split hoof reindeer use as snowshoes, with dew claws behind.
    for (const sx of [-1, 1]) {
      const toe = new THREE.Mesh(ellipsoid(0.014, 0.018, 0.024, sx * 0.011, -0.016, 0.008, 12, 8), hoofMat);
      fetlock.add(toe);
    }
    for (const sx of [-1, 1]) {
      const dew = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 4), hoofMat);
      dew.position.set(sx * 0.012, -0.004, -0.018);
      fetlock.add(dew);
    }
    legs.push({ ...d, hip, knee, fetlock });
    hooves.push(fetlock);
  }

  rig.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  halo.castShadow = false;

  // Rudolph's own glow: sparkling dust from the hooves.
  const trail = hooves.filter((_, i) => i >= 2);

  let flick = 0;
  return {
    model,
    launcher: new THREE.Vector3(0.15 * s, 0.03 * s, 0.0),
    trail,
    light: noseLight,
    trailColor: (turbo) => (turbo ? 0xff6a5a : 0xffd8a0),
    update(t, dt, { moving, turbo }) {
      // Flying gallop: a faster beat while moving.
      const speed = moving ? (turbo ? 11 : 8) : 3.2;
      flick += dt * speed;
      const ph = flick;
      body.rotation.x = Math.sin(ph) * (moving ? 0.07 : 0.03);
      body.position.y = Math.sin(ph + 0.6) * (moving ? 0.02 : 0.01);
      for (const L of legs) {
        const off = L.x < 0 ? 0 : 0.35; // the pair moves a touch out of step
        if (L.front) {
          // Front legs reach forward, then fold under the chest.
          const a = Math.sin(ph + off);
          L.hip.rotation.x = -0.6 - a * (moving ? 0.6 : 0.25);
          L.knee.rotation.x = 1.0 + Math.max(0, a) * (moving ? 1.1 : 0.4);
          L.fetlock.rotation.x = 0.4;
        } else {
          // Hind legs push back and stretch out behind.
          const a = Math.sin(ph + Math.PI + off);
          L.hip.rotation.x = 0.7 + a * (moving ? 0.55 : 0.2);
          L.knee.rotation.x = -0.7 - Math.max(0, -a) * (moving ? 0.8 : 0.3);
          L.fetlock.rotation.x = 0.5;
        }
      }
      neck.rotation.x = -Math.sin(ph) * 0.06;
      head.rotation.x = 0.15 + Math.sin(ph + 1) * 0.05;
      head.rotation.y = Math.sin(t * 0.7) * 0.2;
      // Ear flicks every so often.
      const f = Math.max(0, Math.sin(t * 1.3) - 0.9) * 6;
      ears[0].rotation.x = -0.3 - f * 0.3;
      ears[1].rotation.x = -0.3 - Math.max(0, Math.sin(t * 1.1 + 2) - 0.9) * 1.8;
      tail.rotation.x = Math.sin(t * 6) * 0.05;
      bells.forEach((b, i) => (b.rotation.z = Math.sin(ph * 2 + i) * 0.4));
      // The nose glows and pulses; turbo makes it blaze.
      const pulse = 0.85 + Math.sin(t * 4) * 0.15;
      noseMat.emissiveIntensity = (turbo ? 3 : 1.7) * pulse;
      halo.scale.setScalar((turbo ? 0.26 : 0.16) * pulse);
      noseLight.intensity = (turbo ? 0.8 : 0.35) * pulse;
    },
  };
}
