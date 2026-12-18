import { Storage } from '../core/Storage.js';
import { cleanName, isValidName, NAME_MAX } from '../net/Leaderboard.js';
import { isOffensive } from '../systems/NameFilter.js';
import { HEROES } from '../render/heroes/index.js';
import { HeroPreview } from '../render/HeroPreview.js';

const NAME_HINT = 'Ім’я: 2–16 символів (літери, цифри, пробіл, _ або -)';
const MY_IDS = 'myScoreIds'; // ids of this device's results in the world table, to highlight them

/**
 * Menu screens on top of the live scene: main menu, records, settings,
 * pause and game over ("Як грати" opens the snow page with the rules). Plain DOM; every text is set with
 * textContent. Screens cross-fade; the keyboard moves the focus with the
 * arrows, Enter presses the focused button and Esc goes back.
 */
export class Menu {
  /**
   * @param {HTMLElement} root UI layer
   * @param {object} h handlers and settings access
   * @param {() => void} h.onPlay
   * @param {() => string} h.hero id of the chosen hero
   * @param {(id: string) => void} h.setHero
   * @param {() => void} h.onResume
   * @param {() => void} h.onRestart
   * @param {() => void} h.onMenu
   * @param {() => void} h.onInfo "Як грати": the snow page with the rules
   * @param {() => boolean} h.isMuted
   * @param {() => void} h.toggleMute
   * @param {(() => boolean) | null} h.isDpad null when there is no D-pad (no touch screen)
   * @param {() => void} h.toggleDpad
   * @param {boolean} h.touch
   * @param {() => Array<{score: number, round: number, at: number}>} h.records this device's top 10
   * @param {object} h.leaderboard world table: { enabled, top(), submit(name), pendingCount() }
   */
  constructor(root, h) {
    this.h = h;
    this.el = el('div', 'menu');
    root.append(this.el);
    this.screens = {};
    this.current = null;
    this.readyAt = 0;

    this.#main();
    this.#hero();
    this.#records();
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
    if (this.current && this.current !== name) this.screens[this.current].leave?.();
    s.fill?.(data);
    for (const other of Object.values(this.screens)) other.el.classList.toggle('shown', other === s);
    this.el.classList.add('open');
    this.current = name;
    // A key still held from the game must not press a button right away.
    this.readyAt = performance.now() + (s.guard ?? 0);
    // Keyboard focus on the first control; on touch screens it would only look like a pressed button
    // (and focusing the name field would pop up the keyboard).
    if (!this.h.touch) this.#focus(s.focus ?? 0);
    else document.activeElement?.blur?.();
    this.el.classList.remove('typing');
  }

  hide() {
    if (this.current) this.screens[this.current].leave?.();
    for (const s of Object.values(this.screens)) s.el.classList.remove('shown');
    this.el.classList.remove('open');
    this.current = null;
    document.activeElement?.blur?.();
  }

  /** Updates the settings labels (e.g. after M or the corner sound button). */
  refresh() {
    this.screens.settings.fill();
  }

  /** Keyboard while a screen is shown. Returns true when the key was used. */
  handleKey(e) {
    if (!this.visible) return false;
    const s = this.screens[this.current];
    const buttons = this.#buttons();
    const i = buttons.indexOf(document.activeElement);
    // Typing a name: letters, Space and the arrows belong to the field.
    if (isEditable(document.activeElement)) {
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        document.activeElement.form?.requestSubmit();
      } else if (e.code === 'ArrowDown' || e.code === 'Tab' || e.code === 'Escape') {
        e.preventDefault();
        this.#focus(e.shiftKey ? buttons.length - 1 : i + 1);
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        this.#focus(buttons.length - 1);
      }
      return true;
    }
    if (s.onKey?.(e)) return true;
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
    if (!s) return [];
    return [...s.el.querySelectorAll('button, input')].filter((b) => !b.closest('[hidden]') && !b.disabled);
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
    // Never while the player is typing a name: the field would lose the text cursor.
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' && !isEditable(document.activeElement)) b.focus({ preventScroll: true });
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
        this.#button('Грати', () => this.show('hero'), 'primary'),
        this.#button('Рекорди', () => this.show('records')),
        this.#button('Як грати', () => this.h.onInfo()),
        this.#button('Налаштування', () => this.show('settings')),
      ),
    );
  }

  /** "Обери героя": a turning 3D preview, the three heroes and "Грати". */
  #hero() {
    const s = this.#screen('hero', { title: 'Обери героя', className: 'menu-hero', back: () => this.show('main') });
    const stage = el('div', 'hero-stage');
    const name = el('h3', 'hero-name');
    const about = el('p', 'hero-about');
    const tabs = el('div', 'menu-tabs hero-tabs');
    tabs.setAttribute('role', 'radiogroup');
    tabs.setAttribute('aria-label', 'Герой');
    const prev = this.#button('‹', () => step(-1), 'hero-arrow');
    const next = this.#button('›', () => step(1), 'hero-arrow');
    prev.setAttribute('aria-label', 'Попередній герой');
    next.setAttribute('aria-label', 'Наступний герой');
    prev.tabIndex = next.tabIndex = -1; // the keyboard uses ← → instead
    stage.append(prev, next);
    const buttons = HEROES.map((hero) => {
      const b = this.#button(hero.name, () => pick(hero.id), 'tab hero-tab');
      b.setAttribute('role', 'radio');
      b.dataset.hero = hero.id;
      return b;
    });
    tabs.append(...buttons);
    const play = this.#button('Грати', () => this.h.onPlay(), 'primary');
    s.el.append(stage, name, about, tabs, this.#list(play, this.#button('Назад', () => this.show('main'))));
    s.focus = HEROES.length; // "Грати"

    let preview = null;
    const pick = (id) => {
      const hero = HEROES.find((h) => h.id === id) ?? HEROES[0];
      this.h.setHero(hero.id);
      name.textContent = hero.name;
      about.textContent = hero.about;
      for (const b of buttons) {
        const on = b.dataset.hero === hero.id;
        b.classList.toggle('active', on);
        b.setAttribute('aria-checked', String(on));
      }
      preview?.show(hero.id);
    };
    const step = (d) => {
      const i = HEROES.findIndex((h) => h.id === this.h.hero());
      pick(HEROES[(i + d + HEROES.length) % HEROES.length].id);
    };
    s.fill = () => {
      // The preview's WebGL canvas is made the first time the picker opens.
      if (!preview) {
        try {
          preview = new HeroPreview();
          stage.prepend(preview.canvas);
        } catch {
          stage.hidden = true; // no second WebGL context: the names are enough
        }
      }
      pick(this.h.hero());
      preview?.start();
    };
    s.leave = () => preview?.stop();
    // ← → switch the hero; ↑ ↓ move between the buttons as everywhere else.
    s.onKey = (e) => {
      if (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight' && e.code !== 'KeyA' && e.code !== 'KeyD') return false;
      e.preventDefault();
      step(e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : 1);
      return true;
    };
  }

  #records() {
    const lb = this.h.leaderboard;
    const s = this.#screen('records', { title: 'Рекорди', back: () => this.show('main') });
    const tabs = el('div', 'menu-tabs');
    tabs.setAttribute('role', 'tablist');
    const tabWorld = this.#button('Світ', () => open('world'), 'tab');
    const tabMine = this.#button('Мої', () => open('mine'), 'tab');
    tabs.append(tabWorld, tabMine);
    tabs.hidden = !lb.enabled;
    const status = el('p', 'menu-status');
    status.setAttribute('aria-live', 'polite');
    const table = el('ol', 'menu-records');
    const note = el('p', 'menu-note');
    s.el.append(tabs, status, table, note, this.#list(this.#button('Назад', () => this.show('main'))));

    let tab = 'world';
    let request = 0;
    const open = (name) => {
      tab = lb.enabled ? name : 'mine';
      for (const [b, n] of [
        [tabWorld, 'world'],
        [tabMine, 'mine'],
      ]) {
        b.classList.toggle('active', n === tab);
        b.setAttribute('aria-selected', String(n === tab));
      }
      request++;
      if (tab === 'mine') return showMine('');
      const mine = request;
      table.replaceChildren();
      note.textContent = '';
      setStatus(status, 'Завантажуємо…', true);
      lb.top().then((res) => {
        if (mine !== request || this.current !== 'records') return;
        if (res.ok) {
          setStatus(status, '');
          fillWorld(table, res.rows, myIds());
          if (!res.rows.length) table.append(el('li', 'menu-records-empty', 'Тут ще порожньо. Стань першим!'));
          note.textContent = 'Найкращі гравці світу.';
        } else {
          showMine(res.error === 'offline' ? 'Немає з’єднання, показуємо твої рекорди.' : 'Світова таблиця не відповідає, показуємо твої рекорди.');
        }
      });
    };
    const showMine = (message) => {
      setStatus(status, message);
      table.replaceChildren();
      const rows = this.h.records();
      if (!rows.length) table.append(el('li', 'menu-records-empty', 'Ще немає рекордів. Зіграй першу партію!'));
      rows.forEach((r) => {
        const li = el('li');
        li.append(el('b', '', formatScore(r.score)), el('span', '', `раунд ${r.round}`), el('time', '', formatDate(r.at)));
        table.append(li);
      });
      const waiting = lb.pendingCount();
      note.textContent =
        'Рекорди цього пристрою.' + (waiting ? ` ${waiting} ${plural(waiting, 'результат чекає', 'результати чекають', 'результатів чекають')} на мережу.` : '');
    };
    s.fill = (data) => open(data?.tab ?? 'world');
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
    const lb = this.h.leaderboard;
    const s = this.#screen('gameover', {
      title: 'Кінець гри',
      className: 'menu-gameover',
      back: () => this.h.onMenu(),
      guard: 800,
    });
    const score = el('p', 'menu-score');
    const stats = el('p', 'menu-stats');
    const badge = el('p', 'menu-badge', 'Новий рекорд!');

    // Name for the world table: no accounts, just a name.
    const form = el('form', 'name-form');
    form.noValidate = true;
    const label = el('label', 'name-label', 'Твоє ім’я');
    const input = el('input', 'name-input');
    input.id = 'player-name';
    label.htmlFor = input.id;
    Object.assign(input, { type: 'text', name: 'name', maxLength: NAME_MAX, autocomplete: 'nickname', spellcheck: false, enterKeyHint: 'send' });
    input.setAttribute('autocapitalize', 'words');
    const save = this.#button('Зберегти рекорд', () => form.requestSubmit(), 'primary');
    save.type = 'button';
    form.append(label, input, save);
    const status = el('p', 'menu-status');
    status.setAttribute('aria-live', 'polite');
    const top = el('div', 'go-top');
    const topTitle = el('h3', 'menu-sub', 'Світовий топ-10');
    const table = el('ol', 'menu-records');
    top.append(topTitle, table);
    s.slot = el('div', 'menu-slot');
    s.slot.append(form, status, top);

    // On phones the panel moves up while typing, so the on-screen keyboard doesn't
    // cover the field. Only there: on a computer the panel stays put (moving it under
    // the mouse made it jump between the top and the middle).
    if (this.h.touch) {
      input.addEventListener('focus', () => this.el.classList.add('typing'));
      // Moving the panel back at once would shift a button away from under the finger
      // that is tapping it (the field loses focus on touch-down, the click comes later).
      input.addEventListener('blur', () =>
        setTimeout(() => {
          if (document.activeElement !== input) this.el.classList.remove('typing');
        }, 400),
      );
    }
    input.addEventListener('input', () => setStatus(status, ''));

    let busy = false;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const name = cleanName(input.value);
      input.value = name;
      if (!name) {
        input.focus();
        return setStatus(status, 'Введи своє ім’я, щоб потрапити в таблицю.', false, 'warn');
      }
      if (!isValidName(name)) return setStatus(status, NAME_HINT, false, 'warn');
      if (isOffensive(name)) return setStatus(status, 'Обери, будь ласка, інше ім’я.', false, 'warn');
      Storage.set('playerName', name);
      busy = true;
      input.disabled = save.disabled = true;
      setStatus(status, 'Зберігаємо…', true);
      const res = await lb.submit(name);
      busy = false;
      input.disabled = save.disabled = false;
      if (res.ok) {
        rememberId(res.id);
        form.hidden = true;
        again.classList.add('primary');
        this.#focus(0);
        setStatus(status, res.rank ? `Ти на ${res.rank} місці у світі!` : 'Рекорд збережено!', false, 'good');
        showTop(res);
      } else if (res.error === 'rate_limited') {
        setStatus(status, 'Забагато спроб поспіль. Зачекай кілька секунд і спробуй ще раз.', false, 'warn');
      } else if (res.error === 'invalid_name') {
        setStatus(status, NAME_HINT, false, 'warn');
      } else {
        form.hidden = true;
        again.classList.add('primary');
        this.#focus(0);
        setStatus(
          status,
          res.queued
            ? 'Немає з’єднання. Рекорд збережено, він сам потрапить у світову таблицю, щойно з’явиться мережа.'
            : res.error === 'no_run'
              ? 'Ця гра йшла без з’єднання, тож у світову таблицю вона не потрапить. Рекорд збережено на цьому пристрої.'
              : 'Сервер не прийняв цей результат. Рекорд збережено на цьому пристрої.',
        );
      }
    });

    const showTop = async (mine) => {
      top.hidden = false;
      table.replaceChildren(el('li', 'menu-records-empty', '…'));
      const res = await lb.top();
      if (this.current !== 'gameover') return;
      if (!res.ok) {
        top.hidden = true;
        return;
      }
      fillWorld(table, res.rows, myIds());
      // Below the top 10: the player's own place.
      if (mine?.rank > res.rows.length && mine.id) {
        const li = worldRow({ name: input.value, score: mine.score ?? s.data.score, round: s.data.round });
        li.classList.add('me', 'far');
        li.style.counterSet = `rec ${mine.rank - 1}`;
        table.append(li);
      }
    };

    const again = this.#button('Ще раз', () => this.h.onRestart(), 'primary');
    s.el.append(score, stats, badge, s.slot, this.#list(again, this.#button('В меню', () => this.h.onMenu())));
    s.fill = (data = {}) => {
      const { score: total = 0, round = 1, best = 0, isRecord = false } = data;
      s.data = { score: total, round };
      score.textContent = formatScore(total);
      stats.textContent = isRecord ? `Раунд ${round}` : `Раунд ${round} · Твій рекорд: ${formatScore(best)}`;
      badge.hidden = !isRecord;
      top.hidden = true;
      table.replaceChildren();
      busy = false;
      input.disabled = save.disabled = false;
      const can = lb.enabled && total > 0;
      form.hidden = !can;
      // One red button at a time: "Зберегти рекорд" while there is a name to save.
      again.classList.toggle('primary', !can);
      input.value = can ? (Storage.get('playerName', '') || '') : '';
      setStatus(status, lb.enabled || total <= 0 ? '' : 'Рекорд збережено на цьому пристрої.');
      if (can && !this.h.touch) setTimeout(() => input.select(), 0);
    };
  }
}

/** Fills a world top-10 list; rows whose id is in `mine` are highlighted. */
function fillWorld(table, rows, mine) {
  table.replaceChildren(
    ...rows.map((r) => {
      const li = worldRow(r);
      if (mine.has(r.id)) li.classList.add('me');
      return li;
    }),
  );
}

function worldRow(r) {
  const li = el('li', 'world');
  // Names come from other players: textContent only (el() never uses innerHTML).
  li.append(el('span', 'rec-name', r.name), el('b', '', formatScore(r.score)), el('span', '', `р. ${r.round}`));
  return li;
}

function myIds() {
  const ids = Storage.get(MY_IDS, []);
  return new Set(Array.isArray(ids) ? ids : []);
}

function rememberId(id) {
  if (id == null) return;
  const ids = [...myIds(), id].slice(-50);
  Storage.set(MY_IDS, ids);
}

function setStatus(node, text, loading = false, kind = '') {
  // Nothing to change (e.g. every key typed clears an already empty status): don't touch the DOM.
  const key = `${kind}|${loading}|${text}`;
  if (node.dataset.state === key) return;
  node.dataset.state = key;
  node.replaceChildren();
  node.className = `menu-status ${kind}`;
  if (loading) node.append(el('span', 'snow-spinner', '❄'));
  if (text) node.append(document.createTextNode(text));
}

function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function isEditable(node) {
  return node instanceof HTMLElement && (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' || node.isContentEditable);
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
