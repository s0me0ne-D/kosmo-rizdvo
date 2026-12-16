import { hz } from './Synth.js';

/*
 * Background music, played by the synthesizer from note lists.
 *
 * "main": "Shchedryk", the Ukrainian New Year carol by Mykola Leontovych
 * (1916; the composer died in 1921, so the music is in the public domain),
 * arranged here for bells over its famous four-note ostinato and the
 * descending bass G-F-Eb-D.
 * "boss": an original tense loop on the same motif for Svarliuk's arrival.
 */

// MIDI numbers.
const G4 = 67, A4 = 69, Bb4 = 70, C5 = 72, D5 = 74, Eb5 = 75, F5 = 77;
const D2 = 38, Eb2 = 39, F2 = 41, G2 = 43, A2 = 45, Bb2 = 46, D3 = 50, Cs3 = 49;

/** One 3/4 bar of the ostinato rhythm (quarter, eighth, eighth, quarter) on four notes. */
const figure = (bar, [a, b, c, d], voice) => [
  [bar * 3, a, 1, voice],
  [bar * 3 + 1, b, 0.5, voice],
  [bar * 3 + 1.5, c, 0.5, voice],
  [bar * 3 + 2, d, 1, voice],
];

function shchedryk() {
  const notes = [];
  const ostinato = [Bb4, A4, Bb4, G4];
  const upper = [
    null, null, null, null,
    [D5, C5, D5, Bb4], [D5, C5, D5, Bb4], [D5, C5, D5, Bb4], [D5, C5, D5, Bb4],
    [F5, Eb5, F5, D5], [F5, Eb5, F5, D5], [Eb5, D5, Eb5, C5], [Eb5, D5, Eb5, C5],
    [D5, C5, D5, Bb4], [D5, C5, D5, Bb4], [C5, Bb4, C5, A4], [C5, Bb4, C5, A4],
  ];
  const bass = [G2, F2, Eb2, D2];
  for (let bar = 0; bar < 16; bar++) {
    notes.push(...figure(bar, ostinato, 'bell'));
    if (upper[bar]) notes.push(...figure(bar, upper[bar].map((n) => n + 12), 'high'));
    if (bar >= 4) notes.push([bar * 3, bass[bar % 4], 3, 'bass']);
    // Sleigh bells on every beat.
    for (let b = 0; b < 3; b++) notes.push([bar * 3 + b, 0, 0, 'jingle']);
  }
  return { bpm: 138, beats: 48, notes };
}

function bossTheme() {
  const notes = [];
  const riff = [G2, G2, Bb2, A2, G2, G2, D3, Cs3];
  for (let bar = 0; bar < 8; bar++) {
    riff.forEach((n, i) => notes.push([bar * 4 + i * 0.5, n, 0.4, 'pluck']));
    notes.push([bar * 4, 0, 0, 'kick'], [bar * 4 + 2, 0, 0, 'kick']);
    notes.push([bar * 4 + 1, 0, 0, 'snare'], [bar * 4 + 3, 0, 0, 'snare']);
    if (bar >= 4) {
      [Bb4, A4, Bb4, G4, Bb4, A4, Bb4, G4].forEach((n, i) => notes.push([bar * 4 + i * 0.5, n + 12, 0.4, 'stab']));
    }
  }
  return { bpm: 168, beats: 32, notes };
}

const TRACKS = { main: shchedryk(), boss: bossTheme() };
const LOOKAHEAD = 0.15; // seconds of notes scheduled ahead

export class Music {
  /** @param {import('./Synth.js').Synth} synth */
  constructor(synth) {
    this.synth = synth;
    this.playing = new Map(); // name -> { track, gain, start, nextIndex, loop }
    this.current = null;
    this.timer = null;
  }

  /** Switches to a track with a crossfade (`null` = silence). */
  play(name, fade = 1) {
    const s = this.synth;
    if (!s.ctx || name === this.current) return;
    for (const [n, p] of this.playing) {
      if (n === name) continue;
      s.fade(p.gain, 0.0001, fade);
      p.stopAt = s.now + fade;
    }
    this.current = name;
    if (name && !this.playing.has(name)) {
      const gain = s.ctx.createGain();
      gain.gain.value = 0.0001;
      gain.connect(s.music);
      this.playing.set(name, { track: TRACKS[name], gain, start: s.now + 0.05, index: 0, loop: 0 });
    }
    if (name) {
      const p = this.playing.get(name);
      p.stopAt = null;
      s.fade(p.gain, 1, fade);
    }
    if (!this.timer) this.timer = setInterval(() => this.#schedule(), 25);
  }

  #schedule() {
    const s = this.synth;
    const horizon = s.now + LOOKAHEAD;
    for (const [name, p] of this.playing) {
      if (p.stopAt && s.now > p.stopAt) {
        p.gain.disconnect();
        this.playing.delete(name);
        continue;
      }
      const { notes, bpm, beats } = p.track;
      const beat = 60 / bpm;
      for (;;) {
        const n = notes[p.index];
        const t = p.start + (p.loop * beats + n[0]) * beat;
        if (t > horizon) break;
        if (t >= s.now - 0.02) this.#note(n, t, beat, p.gain);
        p.index++;
        if (p.index >= notes.length) {
          p.index = 0;
          p.loop++;
        }
      }
    }
    if (!this.playing.size) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  #note([, midi, len, voice], t, beat, out) {
    const s = this.synth;
    switch (voice) {
      case 'bell':
        s.bell(hz(midi), { t, vol: 0.2, decay: len * beat * 1.6, out });
        break;
      case 'high':
        s.bell(hz(midi), { t, vol: 0.12, decay: len * beat * 2, out });
        break;
      case 'bass':
        s.tone({ freq: hz(midi), type: 'triangle', t, vol: 0.3, attack: 0.02, decay: len * beat, out });
        break;
      case 'jingle':
        s.noise({ t, vol: 0.05, decay: 0.08, freq: 9000, q: 2, type: 'highpass', out });
        break;
      case 'pluck':
        s.tone({ freq: hz(midi), type: 'square', t, vol: 0.12, decay: len * beat, out });
        s.tone({ freq: hz(midi) / 2, type: 'triangle', t, vol: 0.25, decay: len * beat, out });
        break;
      case 'stab':
        s.tone({ freq: hz(midi), type: 'sawtooth', t, vol: 0.05, attack: 0.01, decay: len * beat, out });
        break;
      case 'kick':
        s.tone({ freq: 140, to: 45, t, vol: 0.6, decay: 0.18, out });
        break;
      case 'snare':
        s.noise({ t, vol: 0.18, decay: 0.12, freq: 2500, q: 0.8, out });
        break;
    }
  }
}
