import * as THREE from 'three';
import { CONFIG } from '../config.js';

const BG_COLOR = CONFIG.colors.background; // deep night blue
const MAX_PIXEL_RATIO = 2;

/**
 * Owns the WebGL renderer, the scene and the global lighting.
 * Game logic never touches this class; it only displays state.
 */
export class Renderer {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BG_COLOR);
    // Fog is measured from the camera; Camera.js keeps the board at a fixed
    // distance (CAMERA_DISTANCE = 80), so far edges fade softly into the night.
    this.scene.fog = new THREE.Fog(BG_COLOR, 84, 110);

    this.#addLights();
  }

  #addLights() {
    // Soft sky/snow fill: cold blue from above, warm bounce from the ground.
    const hemi = new THREE.HemisphereLight(0xbcd4ff, 0x3a2a4a, 1.1);
    this.scene.add(hemi);

    // Moonlight: the only shadow-casting light.
    const sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
    sun.position.set(-8, 14, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera;
    s.left = -12;
    s.right = 12;
    s.top = 12;
    s.bottom = -12;
    s.near = 1;
    s.far = 40;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;
  }

  /** Size the shadow camera to cover a board of the given size (world units). */
  fitShadow(size) {
    const half = size / 2 + 1;
    const s = this.sun.shadow.camera;
    s.left = -half;
    s.right = half;
    s.top = half;
    s.bottom = -half;
    s.updateProjectionMatrix();
  }

  get pixelRatio() {
    return this.renderer.getPixelRatio();
  }

  resize(width, height) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.setSize(width, height, false);
  }

  render(camera) {
    this.renderer.render(this.scene, camera);
  }
}
