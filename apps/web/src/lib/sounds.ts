// Game sounds, synthesised with the Web Audio API: no audio files, nothing to
// download or license. Off unless the player turns them on in Settings.

import type { Colour } from '@qualco-wordle/engine';

type Wave = OscillatorType;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = false;

/** Browsers only allow audio after a user gesture, so the context is made lazily. */
function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (!enabled) return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return { ctx, out: master! };
  } catch {
    return null;
  }
}

/** One note with a quick attack and exponential decay. `at` is seconds from now. */
function tone(freq: number, { at = 0, dur = 0.15, wave = 'sine' as Wave, vol = 1, slideTo }: { at?: number; dur?: number; wave?: Wave; vol?: number; slideTo?: number } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime + at;
  const osc = a.ctx.createOscillator();
  const gain = a.ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(a.out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** A short filtered noise burst, for clicks and taps. */
function click({ at = 0, freq = 2500, dur = 0.03, vol = 0.5 } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime + at;
  const len = Math.ceil(a.ctx.sampleRate * dur);
  const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  const filter = a.ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 1.2;
  const gain = a.ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(a.out);
  src.start(t);
}

// A major pentatonic scale from C5, so any run of reveal notes sounds pleasant.
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];

export const sounds = {
  setEnabled(on: boolean) {
    enabled = on;
    if (!on) void ctx?.suspend();
  },
  get enabled() {
    return enabled;
  },

  key: () => click({ freq: 2600, vol: 0.35 }),
  backspace: () => click({ freq: 1500, vol: 0.3 }),

  /** Not enough letters, not in the word list, or a hard-mode miss. */
  invalid() {
    tone(196, { dur: 0.12, wave: 'square', vol: 0.18 });
    tone(165, { at: 0.11, dur: 0.16, wave: 'square', vol: 0.18 });
  },

  /**
   * One sound per tile, timed to each tile's colour change mid-flip.
   * Green rises up the scale, orange sits in the middle, grey is a soft tock.
   */
  reveal(colours: Colour[], stepMs: number, flipMs: number) {
    colours.forEach((c, i) => {
      const at = (i * stepMs + flipMs / 2) / 1000;
      if (c === 'correct') tone(PENTA[i]! * 1.5, { at, dur: 0.22, wave: 'triangle', vol: 0.7 });
      else if (c === 'present') tone(PENTA[i]!, { at, dur: 0.18, wave: 'triangle', vol: 0.5 });
      else click({ at, freq: 700, dur: 0.05, vol: 0.45 });
    });
  },

  /** A rising arpeggio; bigger and brighter for a one- or two-guess solve. */
  win(guesses: number) {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const step = 0.09;
    notes.forEach((f, i) => {
      tone(f, { at: i * step, dur: 0.35, wave: 'triangle', vol: 0.6 });
      tone(f * 2, { at: i * step, dur: 0.25, wave: 'sine', vol: 0.15 });
    });
    if (guesses <= 2) {
      // A sparkle to go with the confetti.
      [1318.5, 1568, 2093, 2637].forEach((f, i) => tone(f, { at: 0.4 + i * 0.06, dur: 0.18, wave: 'sine', vol: 0.25 }));
    }
  },

  /** A gentle falling phrase, not a "fail" buzzer. */
  lose() {
    [440, 392, 349.23, 293.66].forEach((f, i) => tone(f, { at: i * 0.16, dur: 0.32, wave: 'triangle', vol: 0.45 }));
  },

  /** Played when sounds are switched on, so people hear what they've chosen. */
  preview() {
    [523.25, 783.99].forEach((f, i) => tone(f, { at: i * 0.1, dur: 0.2, wave: 'triangle', vol: 0.5 }));
  },
};
