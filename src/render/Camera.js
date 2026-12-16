import * as THREE from 'three';

// The board faces the player with its near edge (not a corner): the camera
// looks straight "up" the level, tilted ~55° down from horizontal.
const AZIMUTH = 0;
const ELEVATION = (55 * Math.PI) / 180;
// Far enough that tall things near the bottom of the view (Svarliuk's legs on
// the info page) never cross the near plane; orthographic, so the size is the same.
export const CAMERA_DISTANCE = 80;
// Empty margin around the board, as a fraction of the visible size.
const PADDING = 1.03;
// Height above the ground that must stay in frame (trees, characters).
const CONTENT_HEIGHT = 2;

/**
 * Orthographic camera tilted down at the board that always fits all of it,
 * both on landscape and portrait screens.
 */
export class Camera {
  constructor() {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.target = new THREE.Vector3(0, 0, 0);
    this.dir = new THREE.Vector3(
      Math.cos(ELEVATION) * Math.sin(AZIMUTH),
      Math.sin(ELEVATION),
      Math.cos(ELEVATION) * Math.cos(AZIMUTH),
    );
    this.board = { width: 11, height: 11 };
    // Extra shift of the whole view (e.g. sliding over to the instructions).
    this.offset = new THREE.Vector3();
    this.pan = null;
    this.aspect = window.innerWidth / window.innerHeight;
    this.height = window.innerHeight;
    // Screen pixels kept free of the board at the top and bottom
    // (HUD, on-screen touch controls).
    this.insets = { top: 0, bottom: 0 };
    this.#place();
  }

  #place() {
    const look = this.target.clone().add(this.offset);
    this.camera.position.copy(look).addScaledVector(this.dir, CAMERA_DISTANCE);
    this.camera.lookAt(look);
    this.camera.updateMatrixWorld();
  }

  /** Fits a board of `width` × `height` world units centred on the origin. */
  fitToBoard(width, height) {
    this.board = { width, height };
    this.#place();

    // Project the board's bounding box into camera space and measure it.
    const inv = this.camera.matrixWorldInverse;
    const v = new THREE.Vector3();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const x of [-width / 2, width / 2]) {
      for (const z of [-height / 2, height / 2]) {
        for (const y of [-0.5, CONTENT_HEIGHT]) {
          v.set(x, y, z).applyMatrix4(inv);
          minX = Math.min(minX, v.x);
          maxX = Math.max(maxX, v.x);
          minY = Math.min(minY, v.y);
          maxY = Math.max(maxY, v.y);
        }
      }
    }

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    let halfW = ((maxX - minX) / 2) * PADDING;
    let halfH = ((maxY - minY) / 2) * PADDING;
    // The board has to fit into the screen minus the insets.
    const { top, bottom } = this.insets;
    const free = Math.max(0.4, (this.height - top - bottom) / this.height);
    const aspect = this.aspect / free;
    // Grow whichever side is too short for the free area's aspect ratio.
    if (halfW / halfH < aspect) halfW = halfH * aspect;
    else halfH = halfW / aspect;
    // Back to the whole screen, with the board centred in the free area.
    halfH /= free;
    const shift = ((top - bottom) / 2) * ((2 * halfH) / this.height);

    const c = this.camera;
    c.left = cx - halfW;
    c.right = cx + halfW;
    c.top = cy + shift + halfH;
    c.bottom = cy + shift - halfH;
    c.updateProjectionMatrix();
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
    this.camera.zoom = 1 + Math.sin(Math.PI * t) * this.pulseAmount;
    this.camera.updateProjectionMatrix();
    if (t >= 1) this.pulseDuration = null;
  }

  /** Half of the visible diagonal in world units (used to size the snowfall). */
  get viewRadius() {
    const c = this.camera;
    return Math.hypot(c.right - c.left, c.top - c.bottom) / 2;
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
