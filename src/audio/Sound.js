import { Synth, hz } from './Synth.js';
import { Music } from './Music.js';

const STORAGE_KEY = 'kosmo-rizdvo.muted';
// Pentatonic steps for the collect chime: each combo step sounds higher.
const CHIME = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

/**
 * Game audio: listens to EventBus events and plays synthesized sound effects
 * and music. Starts after the first click, tap or key press (browser rule).
 */
export class Sound {
  /**
   * @param {import('../core/EventBus.js').EventBus} bus
   */
  constructor(bus) {
    this.synth = new Synth();
    this.music = new Music(this.synth);
    this.muted = Sound.saved();
    this.state = 'menu';
    this.bossOn = false;

    const unlock = () => {
      if (!this.synth.unlock()) return;
      this.#loadPee();
      this.#applyVolume(0);
      this.#updateMusic();
    };
    for (const type of ['pointerdown', 'keydown', 'touchend']) {
      window.addEventListener(type, unlock, { capture: true });
    }

    const s = this.synth;
    bus.on('score', ({ item, combo }) => {
      if (!item) return;
      const step = CHIME[Math.min(CHIME.length - 1, Math.max(0, (combo || 1) - 1))];
      const gift = item.type === 'gift';
      s.bell(hz((gift ? 84 : 79) + step), { vol: gift ? 0.3 : 0.18, decay: gift ? 0.9 : 0.4 });
      if (gift) s.bell(hz(91 + step), { t: s.now + 0.07, vol: 0.15, decay: 0.7 });
    });
    bus.on('starPickup', () => {
      [0, 4, 7, 12, 16].forEach((n, i) => s.bell(hz(84 + n), { t: s.now + i * 0.06, vol: 0.18, decay: 0.6 }));
    });
    bus.on('powerUp', () => {
      s.tone({ freq: 300, to: 1200, type: 'triangle', vol: 0.2, attack: 0.02, decay: 0.35 });
      s.noise({ vol: 0.12, attack: 0.05, decay: 0.4, freq: 3000, to: 9000, q: 3 });
    });
    bus.on('powerUpEnd', () => {
      s.tone({ freq: 900, to: 300, type: 'triangle', vol: 0.12, decay: 0.3 });
    });
    bus.on('shoot', () => {
      s.noise({ vol: 0.35, attack: 0.01, decay: 0.35, freq: 600, to: 4000, q: 2 });
      s.tone({ freq: 500, to: 1400, type: 'square', vol: 0.06, decay: 0.2 });
    });
    bus.on('enemyHit', () => this.#pop());
    bus.on('knock', () => this.#pop());
    bus.on('bossHit', () => {
      s.tone({ freq: 160, to: 60, type: 'sawtooth', vol: 0.25, decay: 0.35 });
      s.noise({ vol: 0.3, decay: 0.25, freq: 800, q: 1 });
    });
    bus.on('loseLife', () => {
      [72, 67, 63, 55].forEach((n, i) => s.tone({ freq: hz(n), type: 'triangle', t: s.now + i * 0.13, vol: 0.25, decay: 0.25 }));
      s.noise({ vol: 0.2, decay: 0.5, freq: 400, to: 120, q: 1 });
    });
    bus.on('secretReveal', () => {
      [91, 96].forEach((n, i) => s.bell(hz(n), { t: s.now + i * 0.1, vol: 0.12, decay: 0.8 }));
    });
    bus.on('secretGift', () => {
      [72, 76, 79, 84, 88, 91, 96].forEach((n, i) => s.bell(hz(n), { t: s.now + i * 0.07, vol: 0.2, decay: 0.9 }));
    });
    bus.on('lifeGained', () => {
      [72, 76, 79, 84].forEach((n, i) => s.bell(hz(n), { t: s.now + i * 0.08, vol: 0.2, decay: 0.5 }));
    });
    bus.on('roundWin', () => {
      // A little fanfare on the Shchedryk motif, major this time.
      [[79, 0], [78, 0.18], [79, 0.27], [76, 0.36], [84, 0.6], [88, 0.6], [91, 0.6]].forEach(([n, d]) =>
        s.bell(hz(n), { t: s.now + d, vol: 0.22, decay: 1.4 }),
      );
    });
    bus.on('bossSpawn', () => {
      s.tone({ freq: 55, to: 41, type: 'sawtooth', vol: 0.3, attack: 0.05, decay: 1.4 });
      s.noise({ vol: 0.25, attack: 0.2, decay: 1.2, freq: 300, to: 80, q: 1 });
      this.bossOn = true;
      this.#updateMusic();
    });
    bus.on('bossSteal', () => {
      [70, 69, 66].forEach((n, i) => s.tone({ freq: hz(n - 12), type: 'square', t: s.now + i * 0.12, vol: 0.08, decay: 0.15 }));
    });
    bus.on('bossDefeated', () => {
      [67, 71, 74, 79, 83, 86].forEach((n, i) => s.bell(hz(n + 12), { t: s.now + i * 0.07, vol: 0.2, decay: 0.9 }));
      this.bossOn = false;
      this.#updateMusic();
    });
    bus.on('gameOver', () => {
      [67, 66, 65, 62].forEach((n, i) => s.tone({ freq: hz(n), type: 'triangle', t: s.now + i * 0.3, vol: 0.25, attack: 0.02, decay: 0.45 }));
    });
    // Info page: Svarliuk's stream on the snow, with a hiss of melting snow.
    bus.on('peeStart', () => {
      this.pee?.forEach((l) => l.stop(0.05));
      // The team's own recording; until it has loaded, the synthesized trickle.
      if (this.peeRec) {
        this.pee = [s.loopBuffer(this.peeRec.buffer, { vol: 0.9, freq: 14000, fadeIn: 0.08, loopStart: this.peeRec.start, loopEnd: this.peeRec.end })];
      } else {
        const water = s.waterBuffer();
        this.pee = [
          s.loopBuffer(water, { vol: 0.42, freq: 5200 }),
          s.loopBuffer(water, { vol: 0.18, freq: 2600, rate: 0.83 }),
        ];
      }
      this.pee.push(s.loop({ vol: 0.02, freq: 7000, type: 'highpass', fadeIn: 0.6 }));
      s.noise({ vol: 0.18, decay: 0.12, freq: 1400, q: 0.8 }); // first splash
    });
    bus.on('peeStop', () => {
      const last = this.pee ? this.pee.length - 1 : 0;
      this.pee?.forEach((l, i) => l.stop(i === last ? 0.8 : 0.2)); // the snow keeps hissing a moment
      this.pee = null;
    });
    bus.on('stateChange', ({ to }) => {
      this.state = to;
      if (to === 'menu' || to === 'gameOver' || to === 'roundWin') this.bossOn = false;
      this.#applyVolume();
      this.#updateMusic();
    });
  }

  /** Loads the stream recording (public/audio/pee.mp3) once. */
  async #loadPee() {
    if (this.peeLoading) return;
    this.peeLoading = true;
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}audio/pee.mp3`);
      if (!res.ok) return;
      const buffer = await this.synth.ctx.decodeAudioData(await res.arrayBuffer());
      // MP3 decoders add a few silent samples at both ends; loop only the sound,
      // so the 10 s loop (already cross-faded at its seam) has no gap.
      const d = buffer.getChannelData(0);
      let a = 0;
      let b = d.length - 1;
      while (a < b && Math.abs(d[a]) < 1e-4) a++;
      while (b > a && Math.abs(d[b]) < 1e-4) b--;
      this.peeRec = { buffer, start: a / buffer.sampleRate, end: (b + 1) / buffer.sampleRate };
    } catch {
      // Keep the synthesized stream.
    }
  }

  #pop() {
    this.synth.tone({ freq: 700, to: 180, type: 'square', vol: 0.12, decay: 0.15 });
    this.synth.noise({ vol: 0.2, decay: 0.15, freq: 5000, q: 1, type: 'highpass' });
  }

  #updateMusic() {
    if (!this.synth.ctx) return;
    if (this.state === 'gameOver') this.music.play(null, 1);
    else this.music.play(this.bossOn && this.state !== 'menu' ? 'boss' : 'main', 1);
  }

  /** Music is quieter in menus and on pause; everything is silent when muted. */
  #applyVolume(time = 0.4) {
    const s = this.synth;
    if (!s.ctx) return;
    s.fade(s.master, this.muted ? 0 : 0.8, time);
    const quiet = this.state === 'paused' || this.state === 'info' || this.state === 'menu';
    s.fade(s.music, quiet ? 0.2 : 0.5, time || 0.01);
  }

  /** The player's mute choice from localStorage. */
  static saved() {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(STORAGE_KEY, this.muted ? '1' : '0');
    } catch {
      // Not remembered in private mode; still works for this session.
    }
    this.synth.unlock();
    this.#applyVolume(0.15);
    return this.muted;
  }
}
