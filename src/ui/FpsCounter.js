/** Small FPS readout in the corner; created only in dev builds. */
export class FpsCounter {
  constructor(root) {
    this.el = document.createElement('div');
    this.el.className = 'fps';
    root.append(this.el);
    this.frames = 0;
    this.time = 0;
  }

  tick(frameDt) {
    this.frames++;
    this.time += frameDt;
    if (this.time >= 0.5) {
      this.el.textContent = `${Math.round(this.frames / this.time)} FPS`;
      this.frames = 0;
      this.time = 0;
    }
  }
}
