/**
 * Heads-up display: lives, round, score, combo and floating "+N" labels.
 * Plain DOM over the canvas; all text through textContent.
 */
/** HUD names and icons of the power-ups (keys = POWER in systems/PowerUps.js). */
export const POWER_INFO = {
  turbo: { icon: '🚀', label: 'Турбо-двигун' },
  spirit: { icon: '✨', label: 'Святковий дух' },
  magnet: { icon: '🧲', label: 'Магніт' },
  launcher: { icon: '🍬', label: 'Ракетниця' },
};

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
    this.bar = bar;
    this.lives = this.#pill(bar, 'Життя');
    this.round = this.#pill(bar, 'Раунд');
    this.score = this.#pill(bar, 'Очки');

    this.combo = document.createElement('div');
    this.combo.className = 'hud-combo';

    this.bannerEl = document.createElement('div');
    this.bannerEl.className = 'hud-banner';

    // Active power-up: icon in a ring that empties as the time runs out.
    this.power = document.createElement('div');
    this.power.className = 'hud-power';
    this.powerRing = document.createElement('div');
    this.powerRing.className = 'hud-power-ring';
    this.powerIcon = document.createElement('span');
    this.powerIcon.className = 'hud-power-icon';
    this.powerRing.append(this.powerIcon);
    this.powerLabel = document.createElement('div');
    this.powerLabel.className = 'hud-power-label';
    this.power.append(this.powerRing, this.powerLabel);
    this.powerType = null;

    this.el.append(bar, this.combo, this.bannerEl, this.power);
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

  /** Show the active power-up (or hide with type null); remaining 1 → 0; shots for the launcher. */
  setPower(type, remaining = 0, shots = 0) {
    if (type !== this.powerType || shots !== this.powerShots) {
      this.powerType = type;
      this.powerShots = shots;
      const info = POWER_INFO[type];
      this.power.classList.toggle('on', !!info);
      this.power.dataset.type = type ?? '';
      if (info) {
        this.powerIcon.textContent = info.icon;
        // The launcher also shows the shots left.
        this.powerLabel.textContent = shots ? `${info.label} ×${shots}` : info.label;
      }
    }
    if (type) this.powerRing.style.setProperty('--p', remaining.toFixed(3));
  }

  /** Big announcement in the middle of the screen for a few seconds. */
  banner(text, seconds = 2.5) {
    this.bannerEl.textContent = text;
    this.bannerEl.classList.add('on');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => this.bannerEl.classList.remove('on'), seconds * 1000);
  }

  hideBanner() {
    clearTimeout(this.bannerTimer);
    this.bannerEl.classList.remove('on');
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
