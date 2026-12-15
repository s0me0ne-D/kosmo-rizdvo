import * as THREE from 'three';
import { Renderer } from './render/Renderer.js';
import { Camera } from './render/Camera.js';
import { Snow } from './render/Snow.js';
import { Sky } from './render/Sky.js';

// Temporary board size until levels arrive in step 3.
const BOARD_SIZE = 11;

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const camera = new Camera();
const { scene } = renderer;

const sky = new Sky(scene, camera.dir);
const snow = new Snow(scene);

// Temporary snowy ground: a thin white slab so its edges read in isometric view.
const ground = new THREE.Mesh(
  new THREE.BoxGeometry(BOARD_SIZE, 0.4, BOARD_SIZE),
  new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.9 }),
);
ground.position.y = -0.2;
ground.receiveShadow = true;
scene.add(ground);

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.resize(w, h);
  camera.resize(w, h);
  sky.fit(camera.viewRadius, renderer.pixelRatio);
  snow.fit(camera.viewRadius, renderer.pixelRatio);
}
window.addEventListener('resize', onResize);
camera.fitToBoard(BOARD_SIZE, BOARD_SIZE);
onResize();

const timer = new THREE.Timer();
timer.connect(document);
renderer.renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  snow.update(dt);
  sky.update(dt);
  renderer.render(camera.camera);
});
