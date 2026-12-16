import { DIR } from './Input.js';

const STORAGE_KEY = 'kosmo-rizdvo.dpad';
const ARROWS = { up: '▲', left: '◀', right: '▶', down: '▼' };
const LABELS = { up: 'Вгору', left: 'Ліворуч', right: 'Праворуч', down: 'Вниз' };

/**
 * Virtual D-pad at the bottom left. A press works like a key press: the
 * rocket flies that way until the next direction. Off by default (swipes work
 * everywhere); the choice is kept in localStorage.
 */
export class Joystick {
  /**
   * @param {HTMLElement} root UI layer
   * @param {import('./Input.js').Input} input
   */
  constructor(root, input) {
    this.input = input;
    this.el = document.createElement('div');
    this.el.className = 'dpad hidden';
    this.pressed = new Map(); // pointerId -> direction

    for (const dir of [DIR.UP, DIR.LEFT, DIR.RIGHT, DIR.DOWN]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `dpad-btn dpad-${dir}`;
      b.textContent = ARROWS[dir];
      b.setAttribute('aria-label', LABELS[dir]);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        b.setPointerCapture?.(e.pointerId);
        this.pressed.set(e.pointerId, dir);
        b.classList.add('down');
        input.pushDirection(dir);
        input.setHeld(dir, true);
      });
      const up = (e) => {
        const d = this.pressed.get(e.pointerId);
        if (!d) return;
        this.pressed.delete(e.pointerId);
        b.classList.remove('down');
        input.setHeld(d, false);
      };
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, up);
      this.el.append(b);
    }
    root.append(this.el);
    this.enabled = Joystick.saved();
  }

  /** The player's choice from localStorage (off when unknown or blocked). */
  static saved() {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'on';
    } catch {
      return false;
    }
  }

  get enabled() {
    return this._enabled;
  }

  set enabled(on) {
    this._enabled = on;
    try {
      localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
    } catch {
      // Private mode etc.: the choice just is not remembered.
    }
  }

  /** Shows the pad (only when it is turned on). */
  set visible(v) {
    this.el.classList.toggle('hidden', !(v && this._enabled));
    if (!v) this.releaseAll();
  }

  releaseAll() {
    for (const d of this.pressed.values()) this.input.setHeld(d, false);
    this.pressed.clear();
    for (const b of this.el.children) b.classList.remove('down');
  }
}
