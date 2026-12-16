import * as THREE from 'three';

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

/**
 * Cosmonaut riding the rocket astride, facing its nose (+Z). Sizes are in
 * cells (`s` = cell size). The team logo is on his backpack, so it shows
 * whenever the rocket flies away from the camera.
 * Returns the group; call `group.userData.animate(time, moving)` each frame.
 */
export function makeAstronaut(s) {
  const root = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: SUIT, roughness: 0.55 });
  const shade = new THREE.MeshStandardMaterial({ color: SUIT_SHADE, roughness: 0.6 });
  const navy = new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.5, metalness: 0.2 });
  const gold = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.4 });
  const red = new THREE.MeshStandardMaterial({ color: 0xe8384f, roughness: 0.6 });

  const capsule = (r, len, mat) => new THREE.Mesh(new THREE.CapsuleGeometry(r * s, len * s, 6, 12), mat);

  // Torso, leaning a little forward.
  const torso = new THREE.Group();
  torso.position.set(0, 0.25 * s, -0.04 * s);
  torso.rotation.x = 0.08;
  root.add(torso);
  const chest = capsule(0.085, 0.08, suit);
  chest.scale.set(1.05, 1, 0.85);
  torso.add(chest);
  // Chest panel with two little lights.
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.07 * s, 0.045 * s, 0.02 * s), shade);
  panel.position.set(0, 0.01 * s, 0.072 * s);
  torso.add(panel);
  for (const [x, col] of [[-0.017, 0x9be22d], [0.017, 0xe8384f]]) {
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.008 * s, 8, 6),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.8 }),
    );
    led.position.set(x * s, 0.01 * s, 0.083 * s);
    torso.add(led);
  }
  // Belt.
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.083 * s, 0.012 * s, 6, 20), shade);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.02, 0.85, 1);
  belt.position.y = -0.065 * s;
  torso.add(belt);

  // Backpack with the logo.
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.2 * s, 0.07 * s), navy);
  pack.position.set(0, 0.035 * s, -0.095 * s);
  torso.add(pack);
  const logoTex = new THREE.CanvasTexture(logoCanvas());
  logoTex.colorSpace = THREE.SRGBColorSpace;
  logoTex.anisotropy = 4;
  const logo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.175 * s, 0.175 * s),
    new THREE.MeshStandardMaterial({ map: logoTex, roughness: 0.45, emissive: 0xffffff, emissiveMap: logoTex, emissiveIntensity: 0.35 }),
  );
  logo.position.set(0, 0.035 * s, -0.131 * s);
  logo.rotation.y = Math.PI;
  torso.add(logo);
  // Air tanks peeking out at the sides of the pack and a little antenna with a star.
  for (const x of [-0.085, 0.085]) {
    const tank = capsule(0.025, 0.1, shade);
    tank.position.set(x * 1.12 * s, 0.01 * s, -0.095 * s);
    torso.add(tank);
  }
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.004 * s, 0.004 * s, 0.12 * s, 6), shade);
  antenna.position.set(0.05 * s, 0.15 * s, -0.11 * s);
  torso.add(antenna);
  const tip = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.018 * s),
    new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.9 }),
  );
  tip.position.set(0.05 * s, 0.215 * s, -0.11 * s);
  torso.add(tip);

  // Helmet: white shell, golden visor facing forward, a little light on top.
  const head = new THREE.Group();
  head.position.set(0, 0.17 * s, 0.01 * s);
  torso.add(head);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.1 * s, 20, 16), suit);
  head.add(shell);
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.092 * s, 20, 14, Math.PI * 0.1, Math.PI * 0.8, Math.PI * 0.26, Math.PI * 0.42),
    new THREE.MeshStandardMaterial({ color: 0x1d2a5c, metalness: 0.9, roughness: 0.12, emissive: 0x3a2a08, emissiveIntensity: 0.5 }),
  );
  visor.scale.setScalar(1.13);
  head.add(visor);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.1 * s, 0.012 * s, 6, 24), gold);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.07 * s;
  rim.scale.set(0.75, 0.75, 1);
  head.add(rim);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.015 * s, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xbfe8ff, emissive: 0x7fd3ff, emissiveIntensity: 1 }),
  );
  lamp.position.set(0, 0.098 * s, 0.02 * s);
  head.add(lamp);
  // Ear pieces.
  for (const x of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 0.02 * s, 12), shade);
    ear.rotation.z = Math.PI / 2;
    ear.position.x = x * 0.1 * s;
    head.add(ear);
  }

  // Red-and-white striped scarf, its end flapping behind.
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.06 * s, 0.018 * s, 6, 16), red);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.105 * s;
  torso.add(scarf);
  const tail = new THREE.Group();
  // Off to the side, so it never covers the logo.
  tail.position.set(-0.07 * s, 0.1 * s, -0.03 * s);
  torso.add(tail);
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(0.035 * s, 0.008 * s, 0.035 * s),
      i % 2 ? suit : red,
    );
    seg.position.z = -(i + 0.5) * 0.035 * s;
    tail.add(seg);
  }

  // Arms reach forward to hold on to the rocket.
  const arms = [];
  for (const x of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(x * 0.095 * s, 0.045 * s, 0);
    shoulder.rotation.set(-1.05, 0, -x * 0.25);
    torso.add(shoulder);
    const arm = capsule(0.028, 0.1, suit);
    arm.position.y = -0.065 * s;
    shoulder.add(arm);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.033 * s, 10, 8), shade);
    glove.position.y = -0.135 * s;
    shoulder.add(glove);
    arms.push(shoulder);
  }

  // Legs astride the hull, knees bent, boots hanging at the sides.
  for (const x of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(x * 0.07 * s, 0.17 * s, -0.04 * s);
    hip.rotation.set(-1.1, 0, x * 0.75);
    root.add(hip);
    const thigh = capsule(0.035, 0.09, suit);
    thigh.position.y = -0.06 * s;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.12 * s;
    knee.rotation.x = 1.5;
    hip.add(knee);
    const shin = capsule(0.032, 0.08, suit);
    shin.position.y = -0.05 * s;
    knee.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.05 * s, 0.085 * s), navy);
    boot.position.set(0, -0.11 * s, 0.015 * s);
    knee.add(boot);
  }

  root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });

  root.userData.animate = (t, moving) => {
    // Looks around a little, the scarf flaps harder in flight.
    head.rotation.y = Math.sin(t * 0.9) * 0.25;
    head.rotation.x = Math.sin(t * 1.3) * 0.06;
    const flap = moving ? 1 : 0.35;
    tail.rotation.x = -0.2 + Math.sin(t * 14) * 0.25 * flap;
    tail.rotation.y = -0.7 + Math.sin(t * 9) * 0.3 * flap;
    tip.rotation.y = t * 2;
    arms.forEach((a, i) => {
      a.rotation.x = -1.05 + Math.sin(t * 3 + i) * 0.04;
    });
  };
  return root;
}
