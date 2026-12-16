import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const SUIT = 0xf4f6fb;
const SUIT_SHADE = 0xc9d2e6;
const NAVY = 0x0b0838;
const GOLD = 0xffc54a;

/**
 * The team logo on a canvas: a navy tile with a white open ring and a
 * yellow four-point star in the ring's gap.
 */
export function logoCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const u = size / 1400; // the logo is drawn on a 1400-unit grid

  const bg = g.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#140a55');
  bg.addColorStop(0.55, '#07062e');
  bg.addColorStop(1, '#02021a');
  g.fillStyle = bg;
  const r = 180 * u;
  g.beginPath();
  g.roundRect(0, 0, size, size, r);
  g.fill();

  // The mark is drawn larger than in the original tile so it reads on a small patch.
  g.save();
  g.translate(size / 2, size / 2);
  g.scale(1.55, 1.55);
  g.translate(-708 * u, -686 * u); // centre of the mark
  // Open ring: from the right, clockwise around the bottom and left, to the top.
  g.strokeStyle = '#ffffff';
  g.lineWidth = 105 * u;
  g.lineCap = 'butt';
  g.beginPath();
  g.arc(700 * u, 700 * u, 262 * u, 0, (3 * Math.PI) / 2);
  g.stroke();

  // Four-point star with curved sides in the gap.
  const cx = 902 * u;
  const cy = 492 * u;
  const h = 132 * u;
  const k = 0.18; // how far the sides bow in towards the centre
  g.fillStyle = '#ffc54a';
  g.beginPath();
  g.moveTo(cx, cy - h);
  g.quadraticCurveTo(cx + h * k, cy - h * k, cx + h, cy);
  g.quadraticCurveTo(cx + h * k, cy + h * k, cx, cy + h);
  g.quadraticCurveTo(cx - h * k, cy + h * k, cx - h, cy);
  g.quadraticCurveTo(cx - h * k, cy - h * k, cx, cy - h);
  g.fill();
  g.restore();
  return c;
}

/** Off-white suit fabric: soft noise and a few stitched seams. */
function fabricCanvas(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#f2f4f8';
  g.fillRect(0, 0, size, size);
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(120,130,155,0.45)';
  g.lineWidth = 1.2;
  g.setLineDash([3, 2]);
  for (const y of [size * 0.3, size * 0.72]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(size, y);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(size * 0.5, 0);
  g.lineTo(size * 0.5, size);
  g.stroke();
  return c;
}

/** Gold visor: a sky-and-ground reflection with a bright highlight. */
function visorCanvas(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, '#ffe7a3');
  sky.addColorStop(0.45, '#d7891d');
  sky.addColorStop(0.55, '#6b3a10');
  sky.addColorStop(1, '#2a1606');
  g.fillStyle = sky;
  g.fillRect(0, 0, size, size);
  const hi = g.createRadialGradient(size * 0.32, size * 0.3, 0, size * 0.32, size * 0.3, size * 0.22);
  hi.addColorStop(0, 'rgba(255,255,255,0.95)');
  hi.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hi;
  g.fillRect(0, 0, size, size);
  return c;
}

/** Small flag patch for the shoulder. */
function flagCanvas() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 22;
  const g = c.getContext('2d');
  g.fillStyle = '#0057b7';
  g.fillRect(0, 0, 32, 11);
  g.fillStyle = '#ffd700';
  g.fillRect(0, 11, 32, 11);
  return c;
}

function canvasTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Cosmonaut sitting in an open cockpit in the rocket's hull, visible from
 * the waist up, facing the nose (+Z). Sizes are in cells (`s` = cell size).
 * The team logo is on his life-support backpack, so it shows whenever the
 * rocket flies away from the camera.
 * Returns the group; call `group.userData.animate(time, moving)` each frame.
 */
export function makeAstronaut(s) {
  const root = new THREE.Group();
  const fabric = canvasTexture(fabricCanvas());
  fabric.wrapS = fabric.wrapT = THREE.RepeatWrapping;
  const suit = new THREE.MeshStandardMaterial({ color: SUIT, map: fabric, roughness: 0.8 });
  const shade = new THREE.MeshStandardMaterial({ color: SUIT_SHADE, roughness: 0.7 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8c2d6, roughness: 0.3, metalness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1f33, roughness: 0.7 });
  const navy = new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.45, metalness: 0.25 });
  const gold = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.3, metalness: 0.7 });
  const glow = (col, k = 0.9) => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: k });

  const capsule = (r, len, mat) => new THREE.Mesh(new THREE.CapsuleGeometry(r * s, len * s, 6, 14), mat);
  const ring = (r, t, mat) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r * s, t * s, 8, 28), mat);
    m.rotation.x = Math.PI / 2;
    return m;
  };

  // --- Cockpit: an open hatch in the top of the hull. ---
  const COCKPIT_Y = 0.165;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.112 * s, 0.118 * s, 0.07 * s, 28, 1, true), steel);
  collar.position.y = COCKPIT_Y * s;
  const inside = new THREE.Mesh(
    new THREE.CylinderGeometry(0.106 * s, 0.106 * s, 0.07 * s, 28, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x0c0e1c, roughness: 0.9, side: THREE.BackSide }),
  );
  inside.position.y = COCKPIT_Y * s;
  const lip = ring(0.113, 0.011, gold);
  lip.position.y = (COCKPIT_Y + 0.035) * s;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.106 * s, 28), new THREE.MeshStandardMaterial({ color: 0x07080f }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = (COCKPIT_Y - 0.03) * s;
  root.add(collar, inside, lip, floor);
  // Rivets around the hatch.
  const rivetGeo = new THREE.SphereGeometry(0.006 * s, 6, 4);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = new THREE.Mesh(rivetGeo, steel);
    r.position.set(Math.cos(a) * 0.118 * s, (COCKPIT_Y + 0.012) * s, Math.sin(a) * 0.118 * s);
    root.add(r);
  }
  // Curved windscreen in front of him.
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.14 * s, 24, 10, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.2, Math.PI * 0.3),
    new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }),
  );
  glass.position.set(0, (COCKPIT_Y + 0.02) * s, 0.0);
  root.add(glass);

  // --- Torso, from the waist up. ---
  const torso = new THREE.Group();
  torso.position.set(0, 0.26 * s, -0.015 * s);
  torso.rotation.x = 0.06;
  root.add(torso);
  const chest = capsule(0.085, 0.09, suit);
  chest.scale.set(1.08, 1, 0.86);
  chest.position.y = -0.02 * s;
  torso.add(chest);
  // Shoulder pads.
  for (const x of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.045 * s, 14, 10), suit);
    pad.scale.set(1, 0.75, 1);
    pad.position.set(x * 0.085 * s, 0.055 * s, 0);
    torso.add(pad);
  }
  // Flag patch on the left shoulder.
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.035 * s, 0.024 * s), new THREE.MeshStandardMaterial({ map: canvasTexture(flagCanvas()), roughness: 0.7 }));
  flag.position.set(-0.118 * s, 0.03 * s, 0.006 * s);
  flag.rotation.y = -Math.PI / 2;
  torso.add(flag);
  // Chest control unit: box, small screen, three buttons.
  const unit = new THREE.Mesh(new RoundedBoxGeometry(0.09 * s, 0.055 * s, 0.035 * s, 2, 0.008 * s), shade);
  unit.position.set(0, 0.0, 0.075 * s);
  torso.add(unit);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.04 * s, 0.022 * s), glow(0x6dff9e, 0.7));
  screen.position.set(-0.016 * s, 0.006 * s, 0.0935 * s);
  torso.add(screen);
  [[0.022, 0.01, 0xe8384f], [0.034, 0.01, 0xffc54a], [0.028, -0.012, 0x7fd3ff]].forEach(([x, y, col]) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0055 * s, 0.0055 * s, 0.006 * s, 10), glow(col, 0.6));
    b.rotation.x = Math.PI / 2;
    b.position.set(x * s, y * s, 0.094 * s);
    torso.add(b);
  });
  // Neck ring the helmet locks into.
  const neck = ring(0.06, 0.013, steel);
  neck.position.y = 0.088 * s;
  torso.add(neck);

  // --- Life-support backpack with the logo. ---
  const pack = new THREE.Mesh(new RoundedBoxGeometry(0.19 * s, 0.21 * s, 0.08 * s, 3, 0.014 * s), navy);
  pack.position.set(0, 0.025 * s, -0.1 * s);
  torso.add(pack);
  const logo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17 * s, 0.17 * s),
    new THREE.MeshStandardMaterial({ map: canvasTexture(logoCanvas()), roughness: 0.4, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 }),
  );
  logo.material.emissiveMap = logo.material.map;
  logo.material.emissiveIntensity = 0.35;
  logo.position.set(0, 0.025 * s, -0.1405 * s);
  logo.rotation.y = Math.PI;
  torso.add(logo);
  // Vent grille on top of the pack.
  for (let i = 0; i < 5; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.13 * s, 0.006 * s, 0.008 * s), steel);
    slat.position.set(0, 0.133 * s, (-0.075 - i * 0.012) * s);
    torso.add(slat);
  }
  // Oxygen tanks at the sides of the pack.
  for (const x of [-1, 1]) {
    const tank = capsule(0.024, 0.13, steel);
    tank.position.set(x * 0.105 * s, 0.02 * s, -0.1 * s);
    torso.add(tank);
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * s, 0.009 * s, 0.02 * s, 8), gold);
    valve.position.set(x * 0.105 * s, 0.115 * s, -0.1 * s);
    torso.add(valve);
  }
  // Hoses from the pack round to the chest unit.
  for (const x of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x * 0.09 * s, -0.03 * s, -0.07 * s),
      new THREE.Vector3(x * 0.12 * s, -0.045 * s, 0.0),
      new THREE.Vector3(x * 0.075 * s, -0.035 * s, 0.075 * s),
      new THREE.Vector3(x * 0.04 * s, -0.01 * s, 0.085 * s),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.009 * s, 8), x < 0 ? new THREE.MeshStandardMaterial({ color: 0x3a6fd8, roughness: 0.5 }) : new THREE.MeshStandardMaterial({ color: 0xe8384f, roughness: 0.5 }));
    torso.add(hose);
  }
  // Antenna with a little glowing star.
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.003 * s, 0.004 * s, 0.13 * s, 6), steel);
  antenna.position.set(0.065 * s, 0.19 * s, -0.12 * s);
  torso.add(antenna);
  const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.017 * s), glow(GOLD, 1));
  tip.position.set(0.065 * s, 0.26 * s, -0.12 * s);
  torso.add(tip);

  // --- Helmet. ---
  const head = new THREE.Group();
  head.position.set(0, 0.165 * s, 0.005 * s);
  torso.add(head);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.105 * s, 28, 20), new THREE.MeshStandardMaterial({ color: 0xf7f8fb, roughness: 0.25, metalness: 0.1 }));
  head.add(shell);
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.108 * s, 28, 16, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.24, Math.PI * 0.42),
    new THREE.MeshStandardMaterial({ map: canvasTexture(visorCanvas()), metalness: 0.85, roughness: 0.12, emissive: 0x3a2206, emissiveIntensity: 0.4 }),
  );
  head.add(visor);
  // Visor frame: a gold band around the opening.
  const vFrame = new THREE.Mesh(new THREE.TorusGeometry(0.1 * s, 0.008 * s, 6, 28, Math.PI * 0.9), gold);
  vFrame.rotation.set(0.12, 0, Math.PI * 0.05);
  vFrame.position.set(0, -0.005 * s, 0.035 * s);
  vFrame.scale.set(0.92, 0.75, 1);
  head.add(vFrame);
  // Lamps on both sides and a top camera.
  for (const x of [-1, 1]) {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * s, 0.018 * s, 0.03 * s, 12), shade);
    housing.rotation.x = Math.PI / 2;
    housing.position.set(x * 0.1 * s, 0.025 * s, 0.01 * s);
    head.add(housing);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.013 * s, 12), glow(0xdff4ff, 1.2));
    lens.position.set(x * 0.1 * s, 0.025 * s, 0.026 * s);
    head.add(lens);
  }
  const cam = new THREE.Mesh(new RoundedBoxGeometry(0.03 * s, 0.02 * s, 0.035 * s, 2, 0.005 * s), dark);
  cam.position.set(0, 0.104 * s, -0.005 * s);
  head.add(cam);

  // --- Arms, resting on the hatch rim with gloved hands. ---
  const arms = [];
  for (const x of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(x * 0.1 * s, 0.05 * s, 0);
    shoulder.rotation.set(-0.75, 0, -x * 0.2);
    torso.add(shoulder);
    const upper = capsule(0.03, 0.06, suit);
    upper.position.y = -0.05 * s;
    shoulder.add(upper);
    // Accordion folds of the sleeve.
    for (const y of [-0.035, -0.06]) {
      const fold = ring(0.031, 0.006, suit);
      fold.position.y = y * s;
      shoulder.add(fold);
    }
    const elbow = new THREE.Group();
    elbow.position.y = -0.1 * s;
    elbow.rotation.x = -0.9;
    shoulder.add(elbow);
    const fore = capsule(0.027, 0.05, suit);
    fore.position.y = -0.04 * s;
    elbow.add(fore);
    const cuff = ring(0.03, 0.008, steel);
    cuff.position.y = -0.075 * s;
    elbow.add(cuff);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.03 * s, 12, 10), shade);
    glove.scale.set(1, 1.15, 0.8);
    glove.position.y = -0.1 * s;
    elbow.add(glove);
    const thumb = capsule(0.01, 0.018, shade);
    thumb.position.set(-x * 0.022 * s, -0.095 * s, 0.012 * s);
    thumb.rotation.z = x * 0.6;
    elbow.add(thumb);
    arms.push(shoulder);
  }

  root.traverse((o) => {
    if (o.isMesh && o !== glass) o.castShadow = true;
  });

  root.userData.animate = (t, moving) => {
    // Looks around a little; leans into the flight.
    head.rotation.y = Math.sin(t * 0.9) * 0.3;
    head.rotation.x = Math.sin(t * 1.3) * 0.05;
    torso.rotation.x = 0.06 + (moving ? 0.08 : 0);
    tip.rotation.y = t * 2;
    tip.material.emissiveIntensity = 0.7 + Math.sin(t * 5) * 0.3;
    arms.forEach((a, i) => {
      a.rotation.x = -0.75 + Math.sin(t * 3 + i) * 0.03;
    });
  };
  return root;
}
