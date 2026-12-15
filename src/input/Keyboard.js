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
      const dir = KEYMAP[e.code];
      if (dir) {
        e.preventDefault(); // no page scrolling with arrows
        if (!e.repeat) input.pushDirection(dir);
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) input.pushFire();
      }
    });
  }
}
