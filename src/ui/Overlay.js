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
    this.el.append(this.title, this.text);
    root.append(this.el);
  }

  show(title, text = '', { blink = false } = {}) {
    this.title.textContent = title;
    this.text.textContent = text;
    this.text.classList.toggle('blink', blink);
    this.el.classList.remove('hidden');
  }

  hide() {
    this.el.classList.add('hidden');
  }

  /** Click/tap on the overlay. */
  onClick(fn) {
    this.el.addEventListener('click', fn);
  }
}
