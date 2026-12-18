import * as THREE from 'three';
import { HEROES } from './heroes/index.js';
import { Sparkles } from './heroes/Sparkles.js';
import { glowTexture } from './heroes/parts.js';

const MAX_PIXEL_RATIO = 2;

/**
 * A small turntable for the hero picker: the chosen hero hovers over a patch of
 * snow and slowly turns, so the player sees it from every side. It has its own
 * WebGL canvas and only draws while the picker is open.
 */
export class HeroPreview {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'hero-canvas';
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.camera.position.set(0, 0.95, 2.35);
    this.camera.lookAt(0, 0.06, 0);

    this.scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x3a2a4a, 1.2));
    const moon = new THREE.DirectionalLight(0xfff2dd, 2.4);
    moon.position.set(-2, 4, 2.5);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    Object.assign(moon.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.5, far: 10 });
    moon.shadow.bias = -0.0005;
    moon.shadow.normalBias = 0.01;
    this.scene.add(moon);
    // A cool rim light from behind picks out the outline against the night.
    const rim = new THREE.DirectionalLight(0x9fc4ff, 1.4);
    rim.position.set(1.5, 1.5, -3);
    this.scene.add(rim);

    // A round patch of snow with a soft edge.
    const snow = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 48),
      new THREE.MeshStandardMaterial({ color: 0xe9f0ff, roughness: 0.95, alphaMap: glowTexture(), transparent: true }),
    );
    snow.rotation.x = -Math.PI / 2;
    snow.position.y = -0.55;
    snow.receiveShadow = true;
    this.scene.add(snow);

    // The hero's lamp or glowing nose (one light for all heroes, see PlayerView).
    this.light = new THREE.PointLight(0xffffff, 0, 1, 2);
    this.scene.add(this.light);

    this.turn = new THREE.Group();
    this.scene.add(this.turn);
    this.sparkles = new Sparkles(this.scene, 0.06);
    this.models = new Map(); // built lazily, kept for quick switching
    this.time = 0;
    this.running = false;
    this.frame = this.frame.bind(this);
  }

  #model(id) {
    if (!this.models.has(id)) {
      const def = HEROES.find((h) => h.id === id) ?? HEROES[0];
      const hero = def.build(1);
      hero.model.scale.setScalar(1.25);
      this.models.set(id, hero);
    }
    return this.models.get(id);
  }

  /** Builds the other heroes and compiles their shaders in the background, so switching is instant. */
  warm() {
    if (this.warmed) return;
    this.warmed = true;
    const queue = HEROES.map((h) => h.id).filter((id) => id !== this.id);
    const next = () => {
      const id = queue.shift();
      if (!id) return;
      const hero = this.#model(id);
      if (hero.model.parent) return next(); // already on the turntable
      const holder = new THREE.Group();
      holder.add(hero.model);
      Promise.resolve(this.renderer.compileAsync(holder, this.camera, this.scene))
        .catch(() => {})
        .finally(() => {
          if (hero.model.parent === holder) holder.remove(hero.model);
          setTimeout(next, 150);
        });
    };
    setTimeout(next, 300);
  }

  /** Shows the hero with this id. */
  show(id) {
    if (this.id === id) return;
    this.id = id;
    this.#model(id);
    this.turn.clear();
    this.hero = this.models.get(id);
    this.turn.add(this.hero.model);
    this.flip = 0.25; // a little pop when switching
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.warm();
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  stop() {
    this.running = false;
  }

  #resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return false;
    if (w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    return true;
  }

  frame(now) {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.hero || !this.#resize()) return;
    this.time += dt;
    // Turntable, three-quarter view first; bob like in flight.
    this.turn.rotation.y = this.angle ?? 0.6 + this.time * 0.45;
    this.turn.position.y = Math.sin(this.time * 3) * 0.04;
    if (this.flip > 0) {
      this.flip = Math.max(0, this.flip - dt);
      this.turn.scale.setScalar(1 - Math.sin((this.flip / 0.25) * Math.PI) * 0.12);
    } else this.turn.scale.setScalar(1);
    this.hero.update(this.time, dt, { moving: true, turbo: false });
    if (this.hero.trail) {
      this.turn.updateMatrixWorld();
      // Dust streams backwards, as if the hero were flying forward.
      const back = new THREE.Vector3(0, 0, -1.4).applyQuaternion(this.turn.quaternion);
      const at = new THREE.Vector3();
      for (const o of this.hero.trail) this.sparkles.emit(o.getWorldPosition(at), back, 40, dt, this.hero.trailColor(false), 0.03);
    }
    const l = this.hero.light;
    l.anchor.getWorldPosition(this.light.position);
    this.light.color.setHex(l.color);
    this.light.distance = l.distance * 1.25;
    this.light.intensity = l.intensity;
    this.sparkles.update(dt, this.time);
    this.renderer.render(this.scene, this.camera);
  }
}
