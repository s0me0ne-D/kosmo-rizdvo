const STEP = 1 / 60; // fixed logic step, seconds
const MAX_FRAME = 0.25; // clamp long frames (tab switch, debugger) to avoid a spiral of death

/**
 * Fixed-timestep game loop (accumulator pattern).
 * - update(dt) runs exactly 60 times per simulated second, with dt = 1/60.
 * - render(alpha, frameDt) runs once per animation frame; alpha (0..1) is how far
 *   we are between the last two logic steps, for smooth interpolation.
 */
export class Loop {
  constructor({ update, render }) {
    this.update = update;
    this.render = render;
    this.acc = 0;
    this.last = 0;
    this.running = false;
    this.frame = this.frame.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    requestAnimationFrame(this.frame);
  }

  stop() {
    this.running = false;
  }

  frame(now) {
    if (!this.running) return;
    const frameDt = Math.min((now - this.last) / 1000, MAX_FRAME);
    this.last = now;
    this.acc += frameDt;
    while (this.acc >= STEP) {
      this.update(STEP);
      this.acc -= STEP;
    }
    this.render(this.acc / STEP, frameDt);
    requestAnimationFrame(this.frame);
  }
}

export { STEP };
