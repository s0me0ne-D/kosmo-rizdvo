/**
 * Tiny Web Audio synthesizer. Every sound in the game is made here from
 * oscillators and noise, so there are no audio files to download or license.
 *
 * Output chain: voices → sfx / music bus → master → speakers.
 */

/** Frequency of a MIDI note number. */
export const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

export class Synth {
  constructor() {
    this.ctx = null; // created on the first user gesture (browser autoplay rules)
  }

  /** Creates or resumes the audio context; call from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = 0.8;
      // A gentle compressor keeps many overlapping chimes from clipping.
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(c.destination);
      this.sfx = c.createGain();
      this.sfx.gain.value = 0.7;
      this.sfx.connect(this.master);
      this.music = c.createGain();
      this.music.gain.value = 0.5;
      this.music.connect(this.master);
      this.noiseBuffer = this.#makeNoise();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** Smoothly sets a gain node to `value` over `time` seconds. */
  fade(node, value, time = 0.3) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    node.gain.cancelScheduledValues(t);
    node.gain.setValueAtTime(node.gain.value, t);
    node.gain.linearRampToValueAtTime(value, t + time);
  }

  #makeNoise() {
    const c = this.ctx;
    const buf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  /** Attack/decay envelope on a new gain node connected to `out`. */
  #env(out, t, peak, attack, decay) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(out);
    return g;
  }

  /**
   * A single tone.
   * @param {object} o
   * @param {number} o.freq start frequency, Hz
   * @param {number} [o.to] end frequency (pitch slide)
   * @param {OscillatorType} [o.type]
   * @param {number} [o.t] start time (audio clock); default now
   * @param {number} [o.vol] peak volume
   * @param {number} [o.attack]
   * @param {number} [o.decay]
   * @param {AudioNode} [o.out] destination bus
   */
  tone({ freq, to, type = 'sine', t, vol = 0.3, attack = 0.005, decay = 0.3, out }) {
    if (!this.ctx) return;
    const start = t ?? this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (to) o.frequency.exponentialRampToValueAtTime(to, start + attack + decay);
    o.connect(this.#env(out ?? this.sfx, start, vol, attack, decay));
    o.start(start);
    o.stop(start + attack + decay + 0.05);
  }

  /** Bell: a sine with two inharmonic partials and a long ring. */
  bell(freq, { t, vol = 0.25, decay = 1.2, out } = {}) {
    this.tone({ freq, t, vol, decay, out });
    this.tone({ freq: freq * 2.76, t, vol: vol * 0.35, decay: decay * 0.45, out });
    this.tone({ freq: freq * 5.4, t, vol: vol * 0.12, decay: decay * 0.25, out });
  }

  /**
   * A looping noise layer for continuous sounds (a stream, a sizzle).
   * Returns { stop(fade) }.
   */
  loop({ vol = 0.2, freq = 2000, q = 1, type = 'bandpass', wobble = 0, rate = 6, fadeIn = 0.06, out } = {}) {
    if (!this.ctx) return { stop() {} };
    const c = this.ctx;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + fadeIn);
    src.connect(f).connect(g).connect(out ?? this.sfx);
    let lfo = null;
    if (wobble) {
      // Wobbles the filter so the sound is never a flat hiss.
      lfo = c.createOscillator();
      lfo.frequency.value = rate;
      const depth = c.createGain();
      depth.gain.value = wobble;
      lfo.connect(depth).connect(f.frequency);
      lfo.start(t);
    }
    src.start(t, Math.random() * 0.5);
    return {
      stop: (fade = 0.15) => {
        const now = c.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + fade);
        src.stop(now + fade + 0.05);
        lfo?.stop(now + fade + 0.05);
      },
    };
  }

  /**
   * A seamless loop of running water, made the way real liquid sound is made:
   * hundreds of tiny air bubbles, each a short sine "blip" whose pitch rises
   * as it collapses (after Farnell, "Designing Sound"), over a soft rush.
   * Computed once and cached.
   */
  waterBuffer(seconds = 3) {
    if (this.water) return this.water;
    const c = this.ctx;
    const rate = c.sampleRate;
    const n = Math.floor(seconds * rate);
    const buf = c.createBuffer(1, n, rate);
    const d = buf.getChannelData(0);
    const bubbles = Math.floor(seconds * 420);
    for (let b = 0; b < bubbles; b++) {
      const start = Math.floor(Math.random() * n);
      // Mostly small bubbles (high pitch), now and then a bigger gulp.
      const big = Math.random() < 0.12;
      const f0 = big ? 350 + Math.random() * 500 : 900 + Math.pow(Math.random(), 1.6) * 2600;
      const tau = (big ? 0.012 : 0.004) + Math.random() * 0.006; // decay, s
      const rise = 8 + Math.random() * 14; // how fast the pitch climbs
      const amp = (big ? 0.5 : 0.22) * (0.3 + Math.random() * 0.7);
      const len = Math.floor(tau * 5 * rate);
      let phase = 0;
      for (let i = 0; i < len; i++) {
        const t = i / rate;
        const f = f0 * (1 + rise * t);
        phase += (2 * Math.PI * f) / rate;
        // Wrap around so the loop has no seam.
        d[(start + i) % n] += Math.sin(phase) * amp * Math.exp(-t / tau);
      }
    }
    // Soft rush underneath: low-passed noise.
    let lp = 0;
    for (let i = 0; i < n; i++) {
      lp += 0.08 * (Math.random() * 2 - 1 - lp);
      d[i] += lp * 0.9;
    }
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
    for (let i = 0; i < n; i++) d[i] /= peak;
    this.water = buf;
    return buf;
  }

  /** Plays a looping buffer through a filter; returns { stop(fade) }. */
  loopBuffer(buffer, { vol = 0.3, freq = 6000, type = 'lowpass', fadeIn = 0.05, rate = 1, loopStart = 0, loopEnd = 0, out } = {}) {
    if (!this.ctx) return { stop() {} };
    const c = this.ctx;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = loopStart;
    src.loopEnd = loopEnd;
    src.playbackRate.value = rate;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + fadeIn);
    src.connect(f).connect(g).connect(out ?? this.sfx);
    const from = loopStart || 0;
    const to = loopEnd || buffer.duration;
    src.start(t, from + Math.random() * (to - from));
    return {
      stop: (fade = 0.15) => {
        const now = c.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + fade);
        src.stop(now + fade + 0.05);
      },
    };
  }

  /** Filtered noise burst (whooshes, snow crunches, drums). */
  noise({ t, vol = 0.3, attack = 0.005, decay = 0.2, freq = 1200, to, q = 1, type = 'bandpass', out } = {}) {
    if (!this.ctx) return;
    const start = t ?? this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, start);
    if (to) f.frequency.exponentialRampToValueAtTime(to, start + attack + decay);
    src.connect(f).connect(this.#env(out ?? this.sfx, start, vol, attack, decay));
    src.start(start, Math.random() * 0.5);
    src.stop(start + attack + decay + 0.05);
  }
}
