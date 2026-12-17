import * as THREE from 'three';

const MARGIN = 26; // px from the screen edge
const v = new THREE.Vector3();

/**
 * Small arrows at the edge of the screen that point to Koliuchky and
 * Svarliuk the view does not show (the bigger squares scroll). Plain DOM.
 */
export class EnemyArrows {
  constructor(root) {
    this.el = document.createElement('div');
    this.el.className = 'enemy-arrows';
    root.append(this.el);
    this.pool = [];
  }

  #arrow(i) {
    while (this.pool.length <= i) {
      const a = document.createElement('div');
      a.className = 'enemy-arrow';
      a.innerHTML = '<i></i>';
      this.el.append(a);
      this.pool.push(a);
    }
    return this.pool[i];
  }

  /**
   * @param {Array<{pos: THREE.Vector3, color: number|string, boss: boolean}>} targets world positions
   * @param {THREE.Camera} camera
   * @param {{top: number, bottom: number}} insets screen pixels taken by the HUD and the D-pad
   */
  update(targets, camera, insets = { top: 0, bottom: 0 }) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const top = insets.top + MARGIN * 0.6;
    const bottom = h - insets.bottom - MARGIN;
    const cx = w / 2;
    const cy = (top + bottom) / 2;
    let n = 0;
    for (const t of targets) {
      v.copy(t.pos);
      v.y += 0.4;
      v.project(camera);
      const behind = v.z > 1;
      let x = (v.x * 0.5 + 0.5) * w;
      let y = (-v.y * 0.5 + 0.5) * h;
      if (behind) {
        x = w - x;
        y = h * 2;
      }
      // Still (even partly) on screen: no arrow needed.
      const inside = !behind && x > 6 && x < w - 6 && y > insets.top && y < h - insets.bottom;
      if (inside) continue;
      // Where the line from the middle of the free area to the enemy leaves it.
      const dx = x - cx;
      const dy = y - cy;
      const sx = dx === 0 ? Infinity : (dx > 0 ? w - MARGIN - cx : MARGIN - cx) / dx;
      const sy = dy === 0 ? Infinity : (dy > 0 ? bottom - cy : top - cy) / dy;
      const k = Math.min(sx, sy);
      const a = this.#arrow(n++);
      const color = typeof t.color === 'number' ? `#${t.color.toString(16).padStart(6, '0')}` : t.color;
      a.style.setProperty('--c', color);
      a.classList.toggle('boss', t.boss);
      a.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k}px) rotate(${Math.atan2(dy, dx)}rad)`;
      a.hidden = false;
    }
    for (let i = n; i < this.pool.length; i++) this.pool[i].hidden = true;
  }
}
