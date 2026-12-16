import { DIR } from './Input.js';

/** Finger travel in CSS pixels that counts as a swipe. */
export const SWIPE_THRESHOLD = 30;

/**
 * Swipes anywhere on the game canvas. Each swipe moves one cell, like a
 * key press; keeping the finger down after a swipe works like holding the
 * key (steps repeat after CONFIG.player.repeatDelay). A new swipe in
 * another direction can start without lifting the finger.
 */
export class Touch {
  /**
   * @param {HTMLElement} el element that receives the swipes (the canvas)
   * @param {import('./Input.js').Input} input
   * @param {() => boolean} enabled swipes count only while this is true
   */
  constructor(el, input, enabled) {
    this.input = input;
    this.enabled = enabled;
    this.id = null; // pointer being tracked
    this.x = 0;
    this.y = 0;
    this.dir = null; // direction "held" by the finger

    el.addEventListener('pointerdown', (e) => this.#down(e));
    el.addEventListener('pointermove', (e) => this.#move(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      el.addEventListener(type, (e) => this.#up(e));
    }
  }

  #down(e) {
    if (e.pointerType === 'mouse' || this.id !== null || !this.enabled()) return;
    this.id = e.pointerId;
    this.x = e.clientX;
    this.y = e.clientY;
    e.target.setPointerCapture?.(e.pointerId);
  }

  #move(e) {
    if (e.pointerId !== this.id) return;
    if (!this.enabled()) return this.#release();
    const dx = e.clientX - this.x;
    const dy = e.clientY - this.y;
    if (Math.hypot(dx, dy) < SWIPE_THRESHOLD) return;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? DIR.RIGHT : DIR.LEFT) : dy > 0 ? DIR.DOWN : DIR.UP;
    // The next swipe is measured from here.
    this.x = e.clientX;
    this.y = e.clientY;
    if (dir === this.dir) return; // same way: just keep holding
    if (this.dir) this.input.setHeld(this.dir, false);
    this.dir = dir;
    this.input.pushDirection(dir);
    this.input.setHeld(dir, true);
  }

  #up(e) {
    if (e.pointerId === this.id) this.#release();
  }

  #release() {
    if (this.dir) this.input.setHeld(this.dir, false);
    this.dir = null;
    this.id = null;
  }
}
