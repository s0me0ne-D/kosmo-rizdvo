import * as THREE from 'three';

// A real 3D view: a perspective camera tilted down at the board, which faces
// the player with its near edge (not a corner), close enough that the board
// fills the screen.
const AZIMUTH = 0;
const ELEVATION = (48 * Math.PI) / 180;
const FOV = 42; // vertical field of view, degrees
// The info page is laid out for an orthographic view; that camera sits this
// far back so tall things near the bottom of the view (Svarliuk's legs) never
// cross its near plane. Orthographic, so the distance does not change the size.
export const CAMERA_DISTANCE = 80;
// Empty margin around the board, as a fraction of the visible size.
const PADDING = 1.02;
// Height above the ground that must stay in frame (trees, characters).
const CONTENT_HEIGHT = 1.2;

/**
 * Perspective camera that always fits the whole board, on landscape and
 * portrait screens. An orthographic twin (same direction, same scale at the
 * point looked at) gives the info page its flat-view sizes.
 */
export class Camera {
  constructor() {
    this.aspect = window.innerWidth / window.innerHeight;
    this.height = window.innerHeight;
    this.persp = new THREE.PerspectiveCamera(FOV, this.aspect, 0.5, 400);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.camera = this.persp;
    this.target = new THREE.Vector3(0, 0, 0);
    this.dir = new THREE.Vector3(
      Math.cos(ELEVATION) * Math.sin(AZIMUTH),
      Math.sin(ELEVATION),
      Math.cos(ELEVATION) * Math.cos(AZIMUTH),
    );
    this.distance = 30;
    this.center = new THREE.Vector3(); // where the fitted view looks (on the ground)
    this.board = { width: 11, height: 11 };
    // Extra shift of the whole view (e.g. sliding over to the instructions).
    this.offset = new THREE.Vector3();
    this.pan = null;
    // Screen pixels kept free of the board at the top and bottom
    // (HUD, on-screen touch controls).
    this.insets = { top: 0, bottom: 0 };
    this.#place();
  }

  #place() {
    const look = this.target.clone().add(this.center).add(this.offset);
    this.persp.position.copy(look).addScaledVector(this.dir, this.distance);
    this.persp.lookAt(look);
    this.persp.updateMatrixWorld();
    this.ortho.position.copy(look).addScaledVector(this.dir, CAMERA_DISTANCE);
    this.ortho.lookAt(look);
    this.ortho.updateMatrixWorld();
  }

  /** Fits a board of `width` × `height` world units centred on the origin. */
  fitToBoard(width, height) {
    this.board = { width, height };
    const c = this.persp;
    c.aspect = this.aspect;
    c.updateProjectionMatrix();

    // Screen area (in NDC) the board may use.
    const yTop = 1 - (2 * this.insets.top) / this.height;
    const yBottom = -1 + (2 * this.insets.bottom) / this.height;
    const freeH = Math.max(0.6, yTop - yBottom);
    const right = new THREE.Vector3(this.dir.z, 0, -this.dir.x).normalize();
    const away = new THREE.Vector3(-this.dir.x, 0, -this.dir.z).normalize();
    const elev = Math.asin(this.dir.y);
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

    // Projection is not linear in the distance, so close in on the fit in a few passes.
    const v = new THREE.Vector3();
    const saved = this.offset.clone();
    this.offset.set(0, 0, 0);
    for (let pass = 0; pass < 8; pass++) {
      this.#place();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const x of [-width / 2, width / 2]) {
        for (const z of [-height / 2, height / 2]) {
          for (const y of [-0.5, CONTENT_HEIGHT]) {
            v.set(x, y, z).project(c);
            minX = Math.min(minX, v.x);
            maxX = Math.max(maxX, v.x);
            minY = Math.min(minY, v.y);
            maxY = Math.max(maxY, v.y);
          }
        }
      }
      const scale = Math.max(((maxX - minX) * PADDING) / 2, ((maxY - minY) * PADDING) / freeH);
      // Move the look point so the board sits in the middle of the free area.
      const halfH = this.distance * tan;
      const ex = (minX + maxX) / 2;
      const ey = (minY + maxY) / 2 - (yTop + yBottom) / 2;
      this.center.addScaledVector(right, ex * halfH * this.aspect);
      this.center.addScaledVector(away, (ey * halfH) / Math.sin(elev));
      this.distance *= scale;
    }
    this.offset.copy(saved);
    this.#place();

    // The orthographic twin: same scale at the point looked at.
    const halfH = this.distance * tan;
    const o = this.ortho;
    o.left = -halfH * this.aspect;
    o.right = halfH * this.aspect;
    o.top = halfH;
    o.bottom = -halfH;
    o.updateProjectionMatrix();
  }

  /** A copy of the perspective camera as it will be when looking at `offset`. */
  viewFrom(offset) {
    const c = this.persp.clone();
    c.zoom = 1;
    c.updateProjectionMatrix();
    const look = this.target.clone().add(this.center).add(offset);
    c.position.copy(look).addScaledVector(this.dir, this.distance);
    c.lookAt(look);
    c.updateMatrixWorld();
    return c;
  }

  /** Short zoom-in and back (e.g. when the boss appears). */
  pulse(amount = 0.2, duration = 1.6) {
    this.pulseAmount = amount;
    this.pulseTime = 0;
    this.pulseDuration = duration;
  }

  /** Screen-left direction on the ground (unit vector, y = 0). */
  get leftOnGround() {
    return new THREE.Vector3(-this.dir.z, 0, this.dir.x).normalize();
  }

  /** Smoothly slide the view so it looks at `offset` from the board; calls `done` at the end. */
  panTo(offset, duration = 1.1, done = null) {
    this.pan = { from: this.offset.clone(), to: offset.clone(), time: 0, duration, done };
  }

  update(dt) {
    if (this.pan) {
      const p = this.pan;
      p.time += dt;
      const t = Math.min(1, p.time / p.duration);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // ease in-out
      this.offset.lerpVectors(p.from, p.to, e);
      this.#place();
      if (t >= 1) {
        this.pan = null;
        p.done?.();
      }
    }
    if (this.pulseDuration == null) return;
    this.pulseTime += dt;
    const t = Math.min(1, this.pulseTime / this.pulseDuration);
    this.persp.zoom = 1 + Math.sin(Math.PI * t) * this.pulseAmount;
    this.persp.updateProjectionMatrix();
    if (t >= 1) this.pulseDuration = null;
  }

  /** Half of the visible diagonal in world units (used to size the snowfall). */
  get viewRadius() {
    const c = this.ortho;
    // The far side of a tilted perspective view shows more ground.
    return (Math.hypot(c.right - c.left, c.top - c.bottom) / 2) * 1.4;
  }

  /** Keeps `top` / `bottom` screen pixels free of the board. */
  setInsets(top, bottom) {
    this.insets = { top, bottom };
    this.fitToBoard(this.board.width, this.board.height);
  }

  resize(width, height) {
    this.aspect = width / height;
    this.height = height;
    this.fitToBoard(this.board.width, this.board.height);
  }
}
