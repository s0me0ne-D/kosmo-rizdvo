import { Joystick } from '../input/Joystick.js';

/** True on phones and tablets (the main pointer is a finger). */
export const isTouchDevice = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;

/**
 * On-screen controls for touch screens: pause (top left), D-pad switch,
 * the optional D-pad (bottom left) and the round "fire" button (bottom
 * right, only while there are rockets). Created only on touch devices.
 */
export class TouchControls {
  /**
   * @param {HTMLElement} root UI layer
   * @param {import('../input/Input.js').Input} input
   * @param {{onPause: () => void, onLayout: () => void}} handlers
   */
  constructor(root, input, { onPause, onLayout }) {
    this.onLayout = onLayout;
    this.playing = false;
    this.shots = 0;

    this.pause = this.#button('touch-btn touch-pause', '❚❚', 'Пауза', onPause);
    this.toggle = this.#button('touch-btn touch-toggle', '✥', 'Джойстик', () => this.toggleDpad());
    this.fire = this.#button('touch-fire hidden', '', 'Вогонь', () => {}, (e) => {
      e.preventDefault();
      input.pushFire();
    });
    this.fire.innerHTML = '<span aria-hidden="true">🚀</span><b>Вогонь</b>';
    root.append(this.pause, this.toggle, this.fire);
    this.joystick = new Joystick(root, input);
    this.#refresh();
  }

  #button(className, text, label, onClick, onDown) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.textContent = text;
    b.setAttribute('aria-label', label);
    b.title = label;
    // Taps must not reach the canvas (swipes) or the overlay (start).
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      onDown?.(e);
    });
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      b.blur();
      onClick();
    });
    return b;
  }

  /** Is the D-pad switched on (kept in localStorage)? */
  get dpad() {
    return this.joystick.enabled;
  }

  /** D-pad on/off, from the corner switch or the settings screen. */
  toggleDpad() {
    this.joystick.enabled = !this.joystick.enabled;
    this.#refresh();
    this.onLayout();
  }

  /** The D-pad and the buttons are there only during play. */
  set active(on) {
    this.playing = on;
    this.#refresh();
  }

  /** Rockets left: the fire button shows only when there are some. */
  setShots(n) {
    if (n === this.shots) return;
    this.shots = n;
    this.#refresh();
  }

  /** Screen pixels at the bottom taken by the D-pad (for the camera). */
  get bottomInset() {
    return this.joystick.enabled ? 200 : 0;
  }

  #refresh() {
    this.pause.classList.toggle('hidden', !this.playing);
    this.toggle.classList.toggle('hidden', !this.playing);
    this.toggle.classList.toggle('on', this.joystick.enabled);
    this.toggle.setAttribute('aria-pressed', String(this.joystick.enabled));
    this.joystick.visible = this.playing;
    this.fire.classList.toggle('hidden', !(this.playing && this.shots > 0));
  }
}
