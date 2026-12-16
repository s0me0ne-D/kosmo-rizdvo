/**
 * The "i" button (opens the how-to-play page) and the "back to the game"
 * button shown on that page. Plain DOM inside #ui.
 */
export class InfoButtons {
  constructor(root, { onOpen, onClose }) {
    this.open = document.createElement('button');
    this.open.type = 'button';
    this.open.className = 'info-btn';
    this.open.setAttribute('aria-label', 'Як грати');
    this.open.title = 'Як грати (I)';
    this.open.textContent = 'i';

    this.back = document.createElement('button');
    this.back.type = 'button';
    this.back.className = 'info-back hidden';
    this.back.textContent = '← До гри';

    // Clicks must not reach the overlay underneath (it starts the game).
    for (const [btn, fn] of [[this.open, onOpen], [this.back, onClose]]) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        fn();
      });
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    }
    root.append(this.open, this.back);
  }

  /** mode: 'game' (show "i"), 'info' (show "back"), 'none' (show neither). */
  set mode(m) {
    this.open.classList.toggle('hidden', m !== 'game');
    this.back.classList.toggle('hidden', m !== 'info');
  }
}
