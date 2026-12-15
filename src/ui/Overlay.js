/**
 * Full-screen message layer inside #ui (menu, pause, round win, game over).
 * Text is always set with textContent.
 */
export class Overlay {
  constructor(root) {
    this.el = document.createElement('div');
    this.el.className = 'overlay hidden';
    this.title = document.createElement('h1');
    this.text = document.createElement('p');
    this.extra = document.createElement('p');
    this.extra.className = 'overlay-extra';
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'overlay-btn';
    this.el.append(this.title, this.text, this.extra, this.button);
    root.append(this.el);
  }

  /**
   * @param {string} title
   * @param {string} text
   * @param {{blink?: boolean, extra?: string, button?: string}} opts
   */
  show(title, text = '', { blink = false, extra = '', button = '' } = {}) {
    this.title.textContent = title;
    this.text.textContent = text;
    this.text.classList.toggle('blink', blink);
    this.extra.textContent = extra;
    this.extra.hidden = !extra;
    this.button.textContent = button;
    this.button.hidden = !button;
    this.el.classList.remove('hidden');
    if (button) this.button.focus({ preventScroll: true });
  }

  hide() {
    this.el.classList.add('hidden');
  }

  /** Click/tap on the overlay. */
  onClick(fn) {
    this.el.addEventListener('click', fn);
  }

  /** Click on the overlay's button (it also bubbles to onClick). */
  onButton(fn) {
    this.button.addEventListener('click', (e) => {
      e.stopPropagation();
      fn();
    });
  }
}
