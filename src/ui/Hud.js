/**
 * Heads-up display: lives, round, score, combo and floating "+N" labels.
 * Plain DOM over the canvas; all text through textContent.
 */
export class Hud {
  /**
   * @param root #ui element
   * @param bus EventBus
   * @param toScreen () => {x, y} | null: screen position of the rocket for "+N"
   */
  constructor(root, bus, toScreen) {
    this.toScreen = toScreen;
    this.el = document.createElement('div');
    this.el.className = 'hud hidden';

    const bar = document.createElement('div');
    bar.className = 'hud-bar';
    this.lives = this.#pill(bar, 'Життя');
    this.round = this.#pill(bar, 'Раунд');
    this.score = this.#pill(bar, 'Очки');

    this.combo = document.createElement('div');
    this.combo.className = 'hud-combo';

    this.el.append(bar, this.combo);
    root.append(this.el);

    bus.on('score', (e) => this.onScore(e));
    bus.on('comboEnd', () => this.combo.classList.remove('on'));
  }

  #pill(bar, label) {
    const pill = document.createElement('div');
    pill.className = 'hud-pill';
    const value = document.createElement('b');
    pill.append(`${label}: `, value);
    bar.append(pill);
    return value;
  }

  set visible(v) {
    this.el.classList.toggle('hidden', !v);
  }

  setLives(n) {
    this.lives.textContent = String(n);
  }

  setRound(n) {
    this.round.textContent = String(n);
  }

  onScore({ points, total, combo }) {
    this.score.textContent = String(total);
    if (!points) {
      this.combo.classList.remove('on');
      return;
    }
    const pill = this.score.parentElement;
    pill.classList.remove('bump');
    void pill.offsetWidth; // restart the animation
    pill.classList.add('bump');

    if (combo > 1) {
      this.combo.textContent = `Комбо ×${combo}`;
      this.combo.classList.add('on');
    }
    this.floatText(`+${points}`, combo > 1);
  }

  floatText(text, isCombo = false) {
    const pos = this.toScreen?.();
    if (!pos) return;
    const f = document.createElement('div');
    f.className = isCombo ? 'hud-float combo' : 'hud-float';
    f.textContent = text;
    f.style.left = `${pos.x}px`;
    f.style.top = `${pos.y}px`;
    f.addEventListener('animationend', () => f.remove());
    this.el.append(f);
  }
}
