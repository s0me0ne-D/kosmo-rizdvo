import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { furShells } from '../Fur.js';
import { giftMesh } from '../GiftModel.js';
import { canvasTexture, ellipsoid, taperedTube, bentCone, noiseCanvas } from './parts.js';

const RED = 0xb3121f;
const RED_DEEP = 0x7c0a14;
const GOLD = 0xe2b04a;
const SKIN = 0xf0c0a0;

// Side panel of the sleigh in (z forward, y up), cells: low front with a
// scrolled dash, a high back with a curl over the backrest.
const PROFILE = [
  ['move', -0.3, 0.06],
  ['line', 0.2, 0.06],
  ['bez', 0.3, 0.06, 0.33, 0.14, 0.33, 0.22],
  ['bez', 0.33, 0.3, 0.4, 0.35, 0.43, 0.3],
  ['bez', 0.46, 0.25, 0.38, 0.21, 0.365, 0.27],
  ['bez', 0.34, 0.2, 0.26, 0.18, 0.14, 0.19],
  ['line', -0.1, 0.21],
  ['bez', -0.18, 0.22, -0.22, 0.3, -0.26, 0.38],
  ['bez', -0.29, 0.44, -0.37, 0.43, -0.37, 0.36],
  ['bez', -0.37, 0.3, -0.33, 0.2, -0.33, 0.12],
  ['bez', -0.33, 0.08, -0.32, 0.06, -0.3, 0.06],
];
const U0 = -0.4;
const V0 = 0.02;
const UW = 0.88;
const VH = 0.45;

function tracePath(ctx, toX, toY) {
  for (const [op, ...a] of PROFILE) {
    if (op === 'move') ctx.moveTo(toX(a[0]), toY(a[1]));
    else if (op === 'line') ctx.lineTo(toX(a[0]), toY(a[1]));
    else ctx.bezierCurveTo(toX(a[0]), toY(a[1]), toX(a[2]), toY(a[3]), toX(a[4]), toY(a[5]));
  }
}

/** Lacquered red panel with gold pinstripes and scrolls, laid out on the profile. */
function panelCanvas() {
  const W = 512;
  const H = Math.round((W * VH) / UW);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const toX = (u) => ((u - U0) / UW) * W;
  const toY = (v) => H - ((v - V0) / VH) * H;
  g.fillStyle = '#5c0710';
  g.fillRect(0, 0, W, H);
  g.save();
  g.beginPath();
  tracePath(g, toX, toY);
  g.clip();
  const lac = g.createLinearGradient(0, 0, 0, H);
  lac.addColorStop(0, '#d8243a');
  lac.addColorStop(0.55, '#a50f1f');
  lac.addColorStop(1, '#5e0712');
  g.fillStyle = lac;
  g.fillRect(0, 0, W, H);
  // Gold border, then a thin inner pinstripe (the clip keeps both inside).
  g.beginPath();
  tracePath(g, toX, toY);
  g.strokeStyle = '#f2c95c';
  g.lineWidth = 16;
  g.stroke();
  g.strokeStyle = '#5e0712';
  g.lineWidth = 9;
  g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = '#ffd77a';
  g.beginPath();
  g.roundRect(toX(-0.27), toY(0.17), toX(0.22) - toX(-0.27), toY(0.09) - toY(0.17), 10);
  g.stroke();
  // Gold scrolls: mirrored spirals in the middle of the panel.
  const scroll = (cx, cy, dir, r) => {
    g.beginPath();
    for (let a = 0; a < Math.PI * 3.2; a += 0.1) {
      const rr = r * (1 - a / (Math.PI * 3.6));
      const x = cx + dir * Math.cos(a) * rr;
      const y = cy - Math.sin(a) * rr;
      if (a === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  };
  g.lineWidth = 3.5;
  g.strokeStyle = '#f7cf6a';
  const cy = (toY(0.17) + toY(0.09)) / 2;
  const cx = toX(-0.025);
  scroll(cx - 18, cy, -1, 14);
  scroll(cx + 18, cy, 1, 14);
  g.beginPath();
  g.moveTo(cx - 70, cy + 8);
  g.quadraticCurveTo(cx - 40, cy - 14, cx - 18, cy);
  g.moveTo(cx + 70, cy + 8);
  g.quadraticCurveTo(cx + 40, cy - 14, cx + 18, cy);
  g.stroke();
  // A gold star in a ring on the high back.
  g.fillStyle = '#ffd77a';
  const sx = toX(-0.31);
  const sy = toY(0.32);
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 6 : 14;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
  }
  g.fill();
  // Lacquer highlight along the top.
  const hi = g.createLinearGradient(0, toY(0.22), 0, toY(0.15));
  hi.addColorStop(0, 'rgba(255,255,255,0.22)');
  hi.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hi;
  g.fillRect(0, toY(0.24), W, toY(0.15) - toY(0.24));
  g.restore();
  return c;
}

function profileShape() {
  const shape = new THREE.Shape();
  for (const [op, ...a] of PROFILE) {
    if (op === 'move') shape.moveTo(a[0], a[1]);
    else if (op === 'line') shape.lineTo(a[0], a[1]);
    else shape.bezierCurveTo(...a);
  }
  return shape;
}

/** The gilded top edge of a side panel, from the dash curl round to the back scroll. */
function trimCurve(x) {
  const path = new THREE.CurvePath();
  const v = (z, y) => new THREE.Vector3(x, y, z);
  const segs = PROFILE.slice(3, 9);
  let from = v(0.33, 0.22);
  for (const [op, ...a] of segs) {
    if (op === 'line') {
      const to = v(a[0], a[1]);
      path.add(new THREE.LineCurve3(from, to));
      from = to;
    } else {
      const to = v(a[4], a[5]);
      path.add(new THREE.CubicBezierCurve3(from, v(a[0], a[1]), v(a[2], a[3]), to));
      from = to;
    }
  }
  return path;
}

/**
 * Santa in a lacquered sleigh with gilded runners and a sack of presents,
 * front towards +Z. Sizes are in cells (`s`).
 */
export function makeSantaHero(s) {
  const model = new THREE.Group();
  const rig = new THREE.Group(); // rocks a little in flight
  rig.position.y = -0.17 * s;
  rig.scale.setScalar(s);
  model.add(rig);

  // ---------- Materials ----------
  const panelTex = canvasTexture(panelCanvas());
  panelTex.repeat.set(1 / UW, 1 / VH);
  panelTex.offset.set(-U0 / UW, -V0 / VH);
  const lacquer = new THREE.MeshPhysicalMaterial({ map: panelTex, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 });
  const lacquerPlain = new THREE.MeshPhysicalMaterial({ color: 0xa30f1e, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15 });
  const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.95, roughness: 0.22 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x3e2414, roughness: 0.7 });
  const velvetTex = canvasTexture(noiseCanvas('#1f5a37', 16));
  const greenVelvet = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: velvetTex, roughness: 0.9, sheen: 1, sheenColor: 0x7fdca0, sheenRoughness: 0.5 });
  const coatTex = canvasTexture(noiseCanvas('#c8182a', 14));
  coatTex.wrapS = coatTex.wrapT = THREE.RepeatWrapping;
  const coat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: coatTex, roughness: 0.85, sheen: 1, sheenColor: 0xff7a7a, sheenRoughness: 0.4 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 1 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 0.45, metalness: 0.1 });
  const skin = new THREE.MeshPhysicalMaterial({ color: SKIN, roughness: 0.55, sheen: 0.4, sheenColor: 0xffd0c0 });
  const rosy = new THREE.MeshStandardMaterial({ color: 0xe88a80, roughness: 0.6, transparent: true, opacity: 0.55 });
  const burlapTex = canvasTexture(noiseCanvas('#8a6238', 30, 128, 10));
  burlapTex.wrapS = burlapTex.wrapT = THREE.RepeatWrapping;
  burlapTex.repeat.set(3, 3);
  const burlap = new THREE.MeshStandardMaterial({ color: 0xffffff, map: burlapTex, roughness: 1 });

  const furry = (geo, length, repeat, layers = 9, root = 0xd9d6cf, tip = 0xffffff, droop = 0.2) => {
    const m = new THREE.Mesh(geo, white);
    m.add(furShells(geo, { layers, length, root, tip, repeat, droop }));
    return m;
  };

  // ---------- Sleigh ----------
  const shape = profileShape();
  const panelGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 24 });
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(panelGeo, [lacquer, lacquerPlain]);
    panel.rotation.y = -Math.PI / 2; // shape x → +z, extrusion → −x
    panel.position.x = side > 0 ? 0.185 : -0.163;
    rig.add(panel);
    const trim = new THREE.Mesh(new THREE.TubeGeometry(trimCurve(side * 0.175), 90, 0.011, 8), gold);
    rig.add(trim);
  }
  // Floor, front dash, high back.
  const floor = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.03, 0.6, 2, 0.01), wood);
  floor.position.set(0, 0.075, -0.04);
  rig.add(floor);
  const dash = new THREE.Mesh(new RoundedBoxGeometry(0.335, 0.16, 0.02, 2, 0.008), lacquerPlain);
  dash.position.set(0, 0.14, 0.315);
  rig.add(dash);
  const dashTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.35, 10), gold);
  dashTrim.rotation.z = Math.PI / 2;
  dashTrim.position.set(0, 0.222, 0.315);
  rig.add(dashTrim);
  const backShape = new THREE.Shape();
  backShape.moveTo(-0.17, 0.06);
  backShape.lineTo(0.17, 0.06);
  backShape.lineTo(0.17, 0.34);
  backShape.quadraticCurveTo(0.17, 0.41, 0.09, 0.41);
  backShape.quadraticCurveTo(0.0, 0.45, -0.09, 0.41);
  backShape.quadraticCurveTo(-0.17, 0.41, -0.17, 0.34);
  backShape.closePath();
  const back = new THREE.Mesh(new THREE.ExtrudeGeometry(backShape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2 }), lacquerPlain);
  back.position.z = -0.355;
  rig.add(back);
  // Quilted velvet seat and backrest.
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.33, 0.07, 0.2, 3, 0.03), greenVelvet);
  seat.position.set(0, 0.2, -0.22);
  rig.add(seat);
  const rest = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.17, 0.05, 3, 0.022), greenVelvet);
  rest.position.set(0, 0.3, -0.32);
  rest.rotation.x = -0.18;
  rig.add(rest);
  for (const x of [-0.1, 0, 0.1]) {
    for (const y of [0.26, 0.33]) {
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), gold);
      button.position.set(x, y, -0.29 - (y - 0.26) * 0.18);
      rig.add(button);
    }
  }
  // A lantern on the dash.
  const lantern = new THREE.Group();
  const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.04, 6), new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffb43c, emissiveIntensity: 1.6, transparent: true, opacity: 0.9 }));
  const capL = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.02, 6), gold);
  capL.position.y = 0.03;
  lantern.add(cage, capL);
  lantern.position.set(0.14, 0.255, 0.315);
  rig.add(lantern);

  // Runners: gilded steel bent up into curls at the front.
  for (const side of [-1, 1]) {
    const x = side * 0.15;
    const curve = new THREE.CatmullRomCurve3(
      [
        [-0.4, 0.06],
        [-0.36, 0.005],
        [-0.2, -0.01],
        [0.1, -0.01],
        [0.32, 0.0],
        [0.43, 0.05],
        [0.48, 0.14],
        [0.45, 0.21],
        [0.39, 0.21],
        [0.38, 0.16],
        [0.41, 0.14],
      ].map(([z, y]) => new THREE.Vector3(x, y, z)),
    );
    rig.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.013, 8), gold));
    for (const z of [-0.26, -0.02, 0.2]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.075, 8), gold);
      strut.position.set(x, 0.03, z);
      rig.add(strut);
    }
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 8), gold);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.16, 0.47);
  rig.add(bar);

  // ---------- Sack of presents (beside Santa on the seat) ----------
  const sack = new THREE.Group();
  const sackGeo = ellipsoid(0.085, 0.1, 0.08, 0, 0.09, 0, 24, 18);
  const sp = sackGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const y = sp.getY(i);
    // Lumpy, sagging cloth that narrows to a gathered neck.
    const lump = 1 + Math.sin(sp.getX(i) * 60) * 0.04 + Math.cos(sp.getZ(i) * 55 + y * 40) * 0.04;
    const neck = y > 0.15 ? 1 - (y - 0.15) * 6 : 1;
    sp.setXYZ(i, sp.getX(i) * lump * neck, y, sp.getZ(i) * lump * neck);
  }
  sackGeo.computeVertexNormals();
  sack.add(new THREE.Mesh(sackGeo, burlap));
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.007, 6, 16), new THREE.MeshStandardMaterial({ color: 0xc9a25a, roughness: 0.9 }));
  tie.rotation.x = Math.PI / 2;
  tie.position.y = 0.165;
  sack.add(tie);
  [
    [0xe8384f, 0.055, -0.015, 0.215, 0.01, 0.4],
    [0x2fa35a, 0.045, 0.025, 0.205, -0.02, -0.5],
    [0xffc94a, 0.04, 0.0, 0.235, 0.025, 0.2],
  ].forEach(([col, size, x, y, z, rot]) => {
    const g = giftMesh(col, size);
    g.position.set(x, y, z);
    g.rotation.set(rot * 0.4, rot, rot * 0.3);
    sack.add(g);
  });
  sack.position.set(0.085, 0.215, -0.24);
  sack.rotation.z = -0.15;
  rig.add(sack);

  // ---------- Santa ----------
  const santa = new THREE.Group();
  santa.position.set(-0.055, 0.225, -0.22);
  rig.add(santa);

  // Coat: a round belly, slightly leaning back against the rest.
  const body = new THREE.Group();
  body.rotation.x = -0.12;
  santa.add(body);
  const prof = [
    [0.0, 0.0],
    [0.095, 0.0],
    [0.118, 0.035],
    [0.124, 0.075],
    [0.112, 0.125],
    [0.088, 0.165],
    [0.055, 0.19],
    [0.0, 0.196],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const coatGeo = new THREE.LatheGeometry(prof, 28);
  coatGeo.scale(1, 1, 0.92);
  body.add(new THREE.Mesh(coatGeo, coat));
  const rAt = (y) => {
    for (let i = 1; i < prof.length; i++) {
      if (y <= prof[i].y) {
        const k = (y - prof[i - 1].y) / (prof[i].y - prof[i - 1].y);
        return prof[i - 1].x + (prof[i].x - prof[i - 1].x) * k;
      }
    }
    return 0;
  };
  // Fur strip down the front and round the hem.
  const front = new THREE.CatmullRomCurve3([0.01, 0.05, 0.1, 0.15, 0.185].map((y) => new THREE.Vector3(0, y, rAt(y) * 0.92 + 0.004)));
  body.add(furry(new THREE.TubeGeometry(front, 20, 0.016, 8), 0.009, [2, 8], 8));
  body.add(furry(new THREE.TorusGeometry(0.105, 0.02, 10, 30).rotateX(Math.PI / 2).scale(1, 1, 0.92).translate(0, 0.008, 0), 0.01, [10, 2], 8));
  // Belt with a gold buckle.
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.1255, 0.1255, 0.024, 30, 1, true).scale(1, 1, 0.93), leather);
  belt.position.y = 0.075;
  body.add(belt);
  const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.042, 0.034, 0.008, 2, 0.004), gold);
  buckle.position.set(0, 0.075, 0.118);
  body.add(buckle);
  const hole = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.018, 0.01), leather);
  hole.position.set(0, 0.075, 0.12);
  body.add(hole);

  // Legs: seated, knees forward, black boots with fur cuffs on the floor.
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.1, 6, 14), coat);
    thigh.rotation.x = Math.PI / 2;
    thigh.position.set(side * 0.05, 0.02, 0.1);
    santa.add(thigh);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.07, 6, 12), coat);
    shin.position.set(side * 0.052, -0.04, 0.18);
    shin.rotation.x = 0.25;
    santa.add(shin);
    const cuff = furry(new THREE.TorusGeometry(0.036, 0.013, 8, 18).rotateX(Math.PI / 2), 0.007, [6, 2], 6);
    cuff.position.set(side * 0.052, -0.07, 0.19);
    santa.add(cuff);
    const boot = new THREE.Mesh(ellipsoid(0.034, 0.03, 0.06, 0, 0, 0.02), leather);
    boot.position.set(side * 0.052, -0.11, 0.2);
    santa.add(boot);
  }

  // Arms: the left rests on the sack, the right waves now and then.
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.112, 0.15, 0.0);
    body.add(shoulder);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.07, 6, 12), coat);
    upper.position.y = -0.05;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.095;
    shoulder.add(elbow);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.06, 6, 12), coat);
    fore.position.y = -0.045;
    elbow.add(fore);
    const cuff = furry(new THREE.TorusGeometry(0.031, 0.012, 8, 18).rotateX(Math.PI / 2), 0.007, [6, 2], 6);
    cuff.position.y = -0.085;
    elbow.add(cuff);
    const mitten = new THREE.Mesh(ellipsoid(0.021, 0.026, 0.016, 0, -0.11, 0), leather);
    const thumb = new THREE.Mesh(ellipsoid(0.008, 0.014, 0.008, side * -0.017, -0.1, 0.008), leather);
    elbow.add(mitten, thumb);
    arms.push({ side, shoulder, elbow });
  }
  const restArm = (a) => {
    // Hands forward, resting on the knees.
    a.shoulder.rotation.set(-0.35, 0, a.side * 0.38);
    a.elbow.rotation.set(-1.05, 0, -a.side * 0.3);
  };
  arms.forEach(restArm);

  // Head.
  const head = new THREE.Group();
  head.position.set(0, 0.245, 0.01);
  body.add(head);
  head.add(new THREE.Mesh(ellipsoid(0.056, 0.06, 0.054), skin));
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(ellipsoid(0.017, 0.013, 0.008), rosy);
    cheek.position.set(side * 0.032, -0.006, 0.044);
    cheek.rotation.y = side * 0.5;
    head.add(cheek);
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }));
    eyeW.position.set(side * 0.02, 0.012, 0.047);
    eyeW.scale.set(1, 0.75, 0.6);
    head.add(eyeW);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0048, 10, 8), new THREE.MeshStandardMaterial({ color: 0x2d4f7a, roughness: 0.1 }));
    iris.position.set(side * 0.02, 0.012, 0.052);
    head.add(iris);
    // Round gold spectacles.
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0018, 6, 18), gold);
    rim.position.set(side * 0.021, 0.011, 0.058);
    head.add(rim);
    const temple = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, 0.05, 4), gold);
    temple.rotation.x = Math.PI / 2;
    temple.position.set(side * 0.05, 0.012, 0.03);
    head.add(temple);
    // Bushy white eyebrows.
    const brow = furry(new THREE.CapsuleGeometry(0.005, 0.016, 4, 8).rotateZ(Math.PI / 2 + side * 0.25), 0.004, [3, 1], 5);
    brow.position.set(side * 0.021, 0.03, 0.05);
    head.add(brow);
    // Ears peeking out of the hair.
    const ear = new THREE.Mesh(ellipsoid(0.008, 0.015, 0.01), skin);
    ear.position.set(side * 0.055, 0.004, 0.0);
    head.add(ear);
  }
  const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.005, 0.0016, 4, 8, Math.PI), gold);
  bridge.position.set(0, 0.014, 0.06);
  head.add(bridge);
  const nose = new THREE.Mesh(ellipsoid(0.013, 0.012, 0.012), new THREE.MeshPhysicalMaterial({ color: 0xec9f8f, roughness: 0.45, sheen: 0.5 }));
  nose.position.set(0, -0.004, 0.058);
  head.add(nose);
  // Beard: a full, long white beard over the chin and down the chest.
  const beardGeo = new THREE.SphereGeometry(0.062, 24, 16, Math.PI * 0.05, Math.PI * 0.9, Math.PI * 0.45, Math.PI * 0.55);
  const bp = beardGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const y = bp.getY(i);
    // Longer at the bottom and pointing forward a little.
    const k = y < 0 ? 1 + -y * 14 : 1;
    bp.setXYZ(i, bp.getX(i) * (1 - Math.max(0, -y) * 2.5), y * k, bp.getZ(i) + Math.max(0, -y) * 0.25);
  }
  beardGeo.computeVertexNormals();
  const beard = furry(beardGeo, 0.012, [10, 8], 12, 0xe6e3dc, 0xffffff, 0.6);
  beard.material = white;
  beard.position.set(0, -0.004, 0.006);
  head.add(beard);
  // Moustache: two soft curls.
  for (const side of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.016, 0.06),
      new THREE.Vector3(side * 0.02, -0.02, 0.058),
      new THREE.Vector3(side * 0.036, -0.016, 0.048),
      new THREE.Vector3(side * 0.045, -0.006, 0.04),
    ]);
    head.add(furry(taperedTube(c, 0.011, 0.004, 14, 8), 0.005, [4, 2], 7));
  }
  // White hair round the back under the hat.
  const hairGeo = new THREE.SphereGeometry(0.06, 20, 12, Math.PI * 0.6, Math.PI * 1.8, Math.PI * 0.25, Math.PI * 0.4);
  head.add(furry(hairGeo, 0.01, [8, 4], 9, 0xe0ddd6, 0xffffff, 0.5));

  // Hat: a soft red cone flopping back, fur band and a pompom.
  const hat = new THREE.Group();
  hat.position.set(0, 0.035, -0.004);
  hat.rotation.x = -0.18;
  head.add(hat);
  const cone = new THREE.Mesh(bentCone(0.058, 0.14, 2.3, 24, 20), coat);
  cone.position.y = 0.005;
  hat.add(cone);
  hat.add(furry(new THREE.TorusGeometry(0.058, 0.017, 10, 28).rotateX(Math.PI / 2), 0.009, [10, 2], 9));
  const pom = new THREE.Group();
  pom.add(furry(new THREE.SphereGeometry(0.02, 14, 10), 0.012, [3, 2], 10));
  hat.add(pom);
  // The pompom hangs on the cone's drooped tip (the last point of the lathe profile).
  const cp = cone.geometry.attributes.position;
  const tip = new THREE.Vector3().fromBufferAttribute(cp, 20).add(cone.position);
  pom.position.copy(tip);

  rig.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  // A small warm light from the lantern makes the sleigh glow on the snow.
  // (The view owns the real light and places it here, see PlayerView.)
  const lamp = { anchor: new THREE.Object3D(), color: 0xffb44a, intensity: 0.5, distance: 1.6 * s };
  lamp.anchor.position.set(0.14 * s, 0.1 * s, 0.4 * s);
  model.add(lamp.anchor);

  // Magic dust comes off the back of both runners.
  const trail = [-1, 1].map((side) => {
    const o = new THREE.Object3D();
    o.position.set(side * 0.15, 0.02, -0.38);
    rig.add(o);
    return o;
  });

  let waveT = 2;
  return {
    model,
    launcher: new THREE.Vector3(0.24 * s, 0.0, 0.0),
    trail,
    light: lamp,
    trailColor: (turbo) => (turbo ? 0x9fe4ff : 0xffd36a),
    update(t, dt, { moving, turbo }) {
      rig.rotation.x = Math.sin(t * 2.1) * 0.03 - (moving ? 0.04 : 0);
      rig.rotation.z = Math.sin(t * 1.7) * 0.02;
      head.rotation.y = Math.sin(t * 0.8) * 0.35;
      head.rotation.x = Math.sin(t * 1.4) * 0.05;
      body.rotation.z = Math.sin(t * 2.2) * 0.03;
      hat.rotation.z = Math.sin(t * 2.6) * 0.08;
      cage.material.emissiveIntensity = 1.4 + Math.sin(t * 9) * 0.15 + Math.random() * 0.15;
      lamp.intensity = turbo ? 0.9 : 0.5;
      // Every few seconds the right arm waves: "Ho-ho-ho!"
      waveT -= dt;
      if (waveT < -1.8) waveT = 3 + Math.random() * 3;
      const r = arms[1];
      if (waveT < 0) {
        const k = Math.min(1, Math.min(-waveT, 1.8 + waveT) * 4);
        r.shoulder.rotation.set(-0.35 - k * 0.3, 0, 0.38 + k * 1.9);
        r.elbow.rotation.set(-1.05 + k * 0.2, 0, -0.3 + k * (0.2 + Math.sin(t * 14) * 0.35));
      } else restArm(r);
    },
  };
}
