import { DIR } from './Input.js';

const KEYMAP = {
  ArrowUp: DIR.UP,
  KeyW: DIR.UP,
  ArrowDown: DIR.DOWN,
  KeyS: DIR.DOWN,
  ArrowLeft: DIR.LEFT,
  KeyA: DIR.LEFT,
  ArrowRight: DIR.RIGHT,
  KeyD: DIR.RIGHT,
};

/** Keyboard source: WASD / arrows → directions, Space → fire. */
export class Keyboard {
  constructor(input, target = window) {
    target.addEventListener('keydown', (e) => {
      // Keys typed into a text field (the player's name) are not game commands.
      const t = e.target;
      if (t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const dir = KEYMAP[e.code];
      if (dir) {
        e.preventDefault(); // no page scrolling with arrows
        if (!e.repeat) {
          input.pushDirection(dir);
          input.setHeld(dir, true);
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) input.pushFire();
      }
    });
    target.addEventListener('keyup', (e) => {
      const dir = KEYMAP[e.code];
      if (dir) input.setHeld(dir, false);
    });
    // Releasing keys while the window is unfocused must not leave them "held".
    window.addEventListener('blur', () => input.clear());
  }
}
