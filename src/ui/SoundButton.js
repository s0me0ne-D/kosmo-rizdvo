/**
 * Mute button at the top left (below the pause button on touch screens).
 * The choice is kept by Sound in localStorage.
 */
export class SoundButton {
  /**
   * @param {HTMLElement} root UI layer
   * @param {import('../audio/Sound.js').Sound} sound
   * @param {() => void} [onChange] called after every switch (the settings screen shows it too)
   */
  constructor(root, sound, onChange = () => {}) {
    this.onChange = onChange;
    this.el = document.createElement('button');
    this.el.type = 'button';
    this.el.className = 'sound-btn';
    this.#show(sound.muted);
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.el.blur();
      this.#show(sound.toggleMute());
      this.onChange();
    });
    root.append(this.el);
  }

  #show(muted) {
    this.el.textContent = muted ? '🔇' : '🔊';
    const label = muted ? 'Увімкнути звук (M)' : 'Вимкнути звук (M)';
    this.el.setAttribute('aria-label', label);
    this.el.title = label;
    this.el.classList.toggle('muted', muted);
  }

  /** Keyboard shortcut path: flip and refresh the icon. */
  toggle(sound) {
    this.#show(sound.toggleMute());
    this.onChange();
  }
}
