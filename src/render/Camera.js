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
// Main menu: the view slowly circles the board, pulled back a little so the
// corners stay in frame when the board is seen diagonally.
const ORBIT_SPEED = 0.12; // radians per second
const ORBIT_ZOOM = 0.22;
// Boards bigger than the view: the camera follows the rocket once it gets
// into this share of the free screen area next to any of its edges. Measured
// on the screen, not on the ground: far up the tilted view a cell is small,
// so a margin in cells would let the rocket get right up to the top edge.
const FOLLOW_MARGIN = 0.3;
// Sideways it may show this much snow beyond the board's edge.
const FOLLOW_EDGE = 1.2;
const FOLLOW_SPEED = 5; // how quickly it catches up (1/s)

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
    // Menu fly-around: angle around the board and how much of it is applied (0..1).
    this.orbit = { on: false, angle: 0, blend: 0, done: null };
    // Following the rocket on a board bigger than the view: where the view is
    // centred (on the ground) and where it is heading.
    this.follow = new THREE.Vector3();
    this.followGoal = new THREE.Vector3();
    this.area = { width: 11, height: 11 }; // the whole board (the view may show less)
    this.#place();
  }

  #place() {
    const { angle, blend } = this.orbit;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const d = this.dir;
    const dir = new THREE.Vector3(d.x * c + d.z * s, d.y, -d.x * s + d.z * c);
    // While circling, look at the middle of the board rather than the fitted point.
    const look = this.target.clone().addScaledVector(this.center, 1 - blend).addScaledVector(this.follow, 1 - blend).add(this.offset);
    this.persp.position.copy(look).addScaledVector(dir, this.distance * (1 + ORBIT_ZOOM * blend));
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
    const orbit = { ...this.orbit };
    const follow = this.follow.clone();
    this.offset.set(0, 0, 0);
    this.follow.set(0, 0, 0);
    this.orbit.angle = 0;
    this.orbit.blend = 0;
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
    this.follow.copy(follow);
    Object.assign(this.orbit, orbit);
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
    const look = this.target.clone().add(this.center).add(this.follow).add(offset);
    c.position.copy(look).addScaledVector(this.dir, this.distance);
    c.lookAt(look);
    c.updateMatrixWorld();
    return c;
  }

  /** The whole board, when it is bigger than the part the view is fitted to. */
  setArea(width, height) {
    this.area = { width, height };
    this.resetFollow();
  }

  /** Back to the middle of the board at once. */
  resetFollow() {
    this.follow.set(0, 0, 0);
    this.followGoal.set(0, 0, 0);
    this.#place();
  }

  /**
   * Ground distance from the point looked at to where a screen row (NDC y)
   * meets the ground; positive = farther away (up the screen).
   */
  #groundAt(ndcY) {
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const a = Math.atan(ndcY * tanHalf);
    const e = Math.asin(this.dir.y);
    return (this.distance * Math.sin(a)) / Math.sin(e - a);
  }

  /**
   * Keeps `pos` (world, on the ground) comfortably inside the view on a board
   * bigger than the screen: nothing moves while the rocket is well inside;
   * once it gets within FOLLOW_MARGIN of an edge of the free area, the view
   * glides after it, never further than a little past the board's edge.
   */
  track(pos, dt, snap = false) {
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const yTop = 1 - (2 * this.insets.top) / this.height;
    const yBottom = -1 + (2 * this.insets.bottom) / this.height;
    const yMid = (yTop + yBottom) / 2;
    const mid = this.#groundAt(yMid);
    const freeH = yTop - yBottom;
    // Ground from the middle of the free area to where the edge zones start, up and down the screen.
    const dzFar = Math.max(0.5, this.#groundAt(yTop - freeH * FOLLOW_MARGIN) - mid);
    const dzNear = Math.max(0.5, mid - this.#groundAt(yBottom + freeH * FOLLOW_MARGIN));
    // Half the visible width, at the nearest (narrowest) row of the free area.
    const halfW = this.distance * tanHalf * this.aspect * 0.9;

    const g = this.followGoal;
    const dzX = Math.max(0.5, halfW * (1 - 2 * FOLLOW_MARGIN));
    if (pos.x - g.x > dzX) g.x = pos.x - dzX;
    if (g.x - pos.x > dzX) g.x = pos.x + dzX;
    if (g.z - pos.z > dzFar) g.z = pos.z + dzFar; // rocket far up the screen
    if (pos.z - g.z > dzNear) g.z = pos.z - dzNear; // rocket near the bottom
    // At most as far as shows the board's edge where the fitted view shows it
    // (sideways, no further than a little snow past the edge).
    const extraX = (this.area.width - this.board.width) / 2;
    const extraZ = (this.area.height - this.board.height) / 2;
    const rangeX = Math.max(0, Math.min(extraX, this.area.width / 2 + FOLLOW_EDGE - halfW / 0.9));
    const rangeZ = Math.max(0, extraZ);
    g.x = THREE.MathUtils.clamp(g.x, -rangeX, rangeX);
    g.z = THREE.MathUtils.clamp(g.z, -rangeZ, rangeZ);

    if (snap) this.follow.copy(g);
    else this.follow.lerp(g, 1 - Math.exp(-dt * FOLLOW_SPEED));
    this.#place();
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

  /** Main menu: start slowly circling the board. */
  startOrbit() {
    this.orbit.on = true;
    this.orbit.done = null;
  }

  /** Glide back to the game view; `done` runs once it is there. */
  stopOrbit(done = null) {
    const o = this.orbit;
    o.on = false;
    if (o.blend === 0 && o.angle === 0) done?.();
    else o.done = done;
  }

  #updateOrbit(dt) {
    const o = this.orbit;
    if (o.on) {
      o.angle += ORBIT_SPEED * dt;
      if (o.angle > Math.PI) o.angle -= 2 * Math.PI; // keep it within ±π: the way back is short
      o.blend = Math.min(1, o.blend + dt / 2);
    } else if (o.blend > 0 || o.angle !== 0) {
      const k = 1 - Math.exp(-dt * 6);
      o.angle -= o.angle * k;
      o.blend -= o.blend * k;
      if (Math.abs(o.angle) < 0.003 && o.blend < 0.003) {
        o.angle = 0;
        o.blend = 0;
        const done = o.done;
        o.done = null;
        this.#place();
        done?.();
        return;
      }
    } else {
      return;
    }
    this.#place();
  }

  update(dt) {
    this.#updateOrbit(dt);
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
