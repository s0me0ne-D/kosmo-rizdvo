import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG } from '../config.js';

const BG_COLOR = CONFIG.colors.background; // deep night blue
const MAX_PIXEL_RATIO = 2;
const SKY_COLOR = 0x161e48;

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
    // The background goes through tone mapping in the OutputPass, which
    // darkens it; this brighter colour comes out as BG_COLOR on screen.
    this.scene.background = new THREE.Color(SKY_COLOR);
    // Fog is measured from the camera; Camera.js keeps the board at a fixed
    // distance (CAMERA_DISTANCE = 30), so far edges fade softly into the night.
    this.scene.fog = new THREE.Fog(BG_COLOR, 34, 60);

    this.#addLights();
  }

  /**
   * Post-processing: a soft bloom so lit windows, lamps and garlands glow.
   * Only very bright pixels bloom (threshold), so snow and paving stay crisp.
   * Created lazily on the first frame, once the camera exists.
   */
  #composerFor(camera) {
    if (this.composer && this.renderPass.camera === camera) return this.composer;
    const size = this.renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.6, 0.4, 1.0);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(size.x, size.y);
    return this.composer;
  }

  #addLights() {
    // Soft sky/snow fill: cold blue from above, warm bounce from the ground.
    const hemi = new THREE.HemisphereLight(0xa9bcff, 0x6a4a50, 0.95);
    this.scene.add(hemi);

    // Moonlight: the only shadow-casting light.
    const sun = new THREE.DirectionalLight(0xd4dcff, 1.35);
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
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(width, height);
    }
  }

  render(camera) {
    this.#composerFor(camera).render();
  }
}
