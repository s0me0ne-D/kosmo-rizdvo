import { POWER_INFO } from './Hud.js';

const POWER_HINTS = {
  turbo: 'ракета летить швидше',
  spirit: 'Колючки лякаються, їх можна збивати',
  magnet: 'подарунки й цукерки летять до тебе',
  launcher: 'постріли цукерками-тростинками',
};

/**
 * Menu screens on top of the live scene: main menu, records, how to play,
 * settings, pause and game over. Plain DOM; every text is set with
 * textContent. Screens cross-fade; the keyboard moves the focus with the
 * arrows, Enter presses the focused button and Esc goes back.
 */
export class Menu {
  /**
   * @param {HTMLElement} root UI layer
   * @param {object} h handlers and settings access
   * @param {() => void} h.onPlay
   * @param {() => void} h.onResume
   * @param {() => void} h.onRestart
   * @param {() => void} h.onMenu
   * @param {() => void} h.onInfo the snow page with the rules
   * @param {() => boolean} h.isMuted
   * @param {() => void} h.toggleMute
   * @param {(() => boolean) | null} h.isDpad null when there is no D-pad (no touch screen)
   * @param {() => void} h.toggleDpad
   * @param {boolean} h.touch
   * @param {() => Array<{score: number, round: number, at: number}>} h.records
   */
  constructor(root, h) {
    this.h = h;
    this.el = el('div', 'menu');
    root.append(this.el);
    this.screens = {};
    this.current = null;
    this.readyAt = 0;

    this.#main();
    this.#records();
    this.#howto();
    this.#settings();
    this.#pause();
    this.#gameOver();

    // Clicks and taps on the menu must not reach the canvas (swipes) or the game.
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  get visible() {
    return this.current !== null;
  }

  /** Shows a screen (name from this.screens); `data` fills the game over screen. */
  show(name, data) {
    const s = this.screens[name];
    if (!s) return;
    s.fill?.(data);
    for (const other of Object.values(this.screens)) other.el.classList.toggle('shown', other === s);
    this.el.classList.add('open');
    this.current = name;
    // A key still held from the game must not press a button right away.
    this.readyAt = performance.now() + (s.guard ?? 0);
    // Keyboard focus on the first button; on touch screens it would only look like a pressed button.
    if (!this.h.touch) this.#focus(0);
    else document.activeElement?.blur?.();
  }

  hide() {
    for (const s of Object.values(this.screens)) s.el.classList.remove('shown');
    this.el.classList.remove('open');
    this.current = null;
    document.activeElement?.blur?.();
  }

  /** Updates the settings labels (e.g. after M or the corner sound button). */
  refresh() {
    this.screens.settings.fill();
  }

  /** Space for the name field of the game over screen (step 17). */
  get nameSlot() {
    return this.screens.gameover.slot;
  }

  /** Keyboard while a screen is shown. Returns true when the key was used. */
  handleKey(e) {
    if (!this.visible) return false;
    const s = this.screens[this.current];
    const buttons = this.#buttons();
    const i = buttons.indexOf(document.activeElement);
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
      case 'ArrowLeft':
      case 'KeyA':
        e.preventDefault();
        this.#focus(i <= 0 ? buttons.length - 1 : i - 1);
        return true;
      case 'ArrowDown':
      case 'KeyS':
      case 'ArrowRight':
      case 'KeyD':
      case 'Tab':
        e.preventDefault();
        this.#focus(e.shiftKey ? Math.max(0, i - 1) : (i + 1) % buttons.length);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        e.preventDefault();
        (buttons[i] ?? buttons[0])?.click();
        return true;
      case 'Escape':
      case 'KeyP':
        if (e.code === 'KeyP' && this.current !== 'pause') return true;
        e.preventDefault();
        if (this.#ready()) s.back?.();
        return true;
      default:
        return true;
    }
  }

  #ready() {
    return performance.now() >= this.readyAt;
  }

  #buttons() {
    const s = this.screens[this.current];
    return s ? [...s.el.querySelectorAll('button:not([hidden])')] : [];
  }

  #focus(i) {
    const b = this.#buttons()[i];
    b?.focus({ preventScroll: true });
  }

  #screen(name, { title, className = '', back, guard } = {}) {
    const s = { el: el('section', `menu-screen ${className}`), back, guard };
    if (title) s.el.append(el('h2', 'menu-title', title));
    this.el.append(s.el);
    this.screens[name] = s;
    return s;
  }

  #button(label, action, kind = '') {
    const b = el('button', `menu-btn ${kind}`, label);
    b.type = 'button';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.#ready()) action();
    });
    // Hovering with the mouse moves the keyboard focus too, so there is one highlight.
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') b.focus({ preventScroll: true });
    });
    return b;
  }

  #list(...buttons) {
    const box = el('div', 'menu-list');
    box.append(...buttons);
    return box;
  }

  #main() {
    const s = this.#screen('main', { className: 'menu-main' });
    const logo = el('h1', 'menu-logo');
    logo.append(el('span', 'menu-logo-a', 'Космо'), el('span', 'menu-logo-b', 'Різдво'));
    const tagline = el('p', 'menu-tagline', 'Сварлюк хоче вкрасти Різдво. Поверни подарунки під ялинку!');
    s.el.append(
      logo,
      tagline,
      this.#list(
        this.#button('Грати', () => this.h.onPlay(), 'primary'),
        this.#button('Рекорди', () => this.show('records')),
        this.#button('Як грати', () => this.show('howto')),
        this.#button('Налаштування', () => this.show('settings')),
      ),
    );
  }

  #records() {
    const s = this.#screen('records', { title: 'Рекорди', back: () => this.show('main') });
    const table = el('ol', 'menu-records');
    const note = el('p', 'menu-note', 'Рекорди цього пристрою. Світова таблиця з’явиться згодом.');
    s.el.append(table, note, this.#list(this.#button('Назад', () => this.show('main'))));
    s.fill = () => {
      table.replaceChildren();
      const rows = this.h.records();
      if (!rows.length) {
        table.append(el('li', 'menu-records-empty', 'Ще немає рекордів. Зіграй першу партію!'));
        return;
      }
      rows.forEach((r) => {
        const li = el('li');
        li.append(
          el('b', '', formatScore(r.score)),
          el('span', '', `раунд ${r.round}`),
          el('time', '', formatDate(r.at)),
        );
        table.append(li);
      });
    };
  }

  #howto() {
    const s = this.#screen('howto', { title: 'Як грати', className: 'menu-howto', back: () => this.show('main') });
    const story = el(
      'p',
      'menu-story',
      'Буркотливий Сварлюк і його Колючки хочуть зіпсувати свято. Літай ракетою засніженим Ринком, збирай подарунки, і вони полетять під ялинку. Збереш усі, і раунд пройдено.',
    );
    const controls = el('ul', 'menu-controls');
    const rows = this.h.touch
      ? [
          ['Свайп', 'задає напрямок, ракета летить, доки не зміниш його'],
          ['🚀 Вогонь', 'стріляє, коли є Ракетниця'],
          ['❚❚', 'пауза'],
        ]
      : [
          ['Стрілки / WASD', 'задають напрямок, ракета летить, доки не зміниш його'],
          ['Пробіл', 'стріляє, коли є Ракетниця'],
          ['Esc / P', 'пауза'],
        ];
    for (const [key, text] of rows) {
      const li = el('li');
      li.append(el('kbd', '', key), el('span', '', text));
      controls.append(li);
    }
    const powers = el('ul', 'menu-powers');
    for (const [type, info] of Object.entries(POWER_INFO)) {
      const li = el('li');
      li.append(el('span', 'menu-power-icon', info.icon), el('b', '', info.label), el('span', '', POWER_HINTS[type]));
      powers.append(li);
    }
    s.el.append(
      story,
      controls,
      el('h3', 'menu-sub', '⭐ Зірки дають силу'),
      powers,
      this.#list(
        this.#button('Правила на снігу', () => this.h.onInfo()),
        this.#button('Назад', () => this.show('main')),
      ),
    );
  }

  #settings() {
    const s = this.#screen('settings', { title: 'Налаштування', back: () => this.show('main') });
    const sound = this.#button('', () => {
      this.h.toggleMute();
      s.fill();
    }, 'toggle');
    const dpad = this.#button('', () => {
      this.h.toggleDpad();
      s.fill();
    }, 'toggle');
    dpad.hidden = !this.h.isDpad;
    s.el.append(this.#list(sound, dpad, this.#button('Назад', () => this.show('main'))));
    s.fill = () => {
      setToggle(sound, 'Звук', !this.h.isMuted());
      if (this.h.isDpad) setToggle(dpad, 'Джойстик', this.h.isDpad());
    };
    s.fill();
  }

  #pause() {
    const s = this.#screen('pause', { title: 'Пауза', back: () => this.h.onResume() });
    s.el.append(
      this.#list(
        this.#button('Продовжити', () => this.h.onResume(), 'primary'),
        this.#button('Заново', () => this.h.onRestart()),
        this.#button('В меню', () => this.h.onMenu()),
      ),
    );
  }

  #gameOver() {
    const s = this.#screen('gameover', {
      title: 'Кінець гри',
      className: 'menu-gameover',
      back: () => this.h.onMenu(),
      guard: 800,
    });
    const score = el('p', 'menu-score');
    const stats = el('p', 'menu-stats');
    const badge = el('p', 'menu-badge', 'Новий рекорд!');
    // Step 17 puts the name field and the world top 10 here.
    s.slot = el('div', 'menu-slot');
    s.el.append(
      score,
      stats,
      badge,
      s.slot,
      this.#list(this.#button('Ще раз', () => this.h.onRestart(), 'primary'), this.#button('В меню', () => this.h.onMenu())),
    );
    s.fill = ({ score: total = 0, round = 1, best = 0, isRecord = false } = {}) => {
      score.textContent = formatScore(total);
      stats.textContent = isRecord ? `Раунд ${round}` : `Раунд ${round} · Твій рекорд: ${formatScore(best)}`;
      badge.hidden = !isRecord;
    };
  }
}

function el(tag, className = '', text = '') {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}

function setToggle(button, label, on) {
  button.replaceChildren(el('span', '', label), el('b', on ? 'on' : 'off', on ? 'Увімк.' : 'Вимк.'));
  button.setAttribute('aria-pressed', String(on));
}

/** 12345 → "12 345". */
export function formatScore(n) {
  return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function formatDate(ms) {
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}
