import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A minimal fake of the Web Audio API that records which notes start, and when. */
function fakeAudio() {
  const started: { kind: 'tone' | 'click'; freq: number; at: number }[] = [];
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  const node = () => ({ connect: vi.fn((n: unknown) => n) });
  let created = 0;
  class FakeContext {
    currentTime = 10;
    sampleRate = 8000;
    state = 'running';
    destination = node();
    constructor() {
      created++;
    }
    resume = vi.fn();
    suspend = vi.fn();
    createGain = () => ({ ...node(), gain: param() });
    createBiquadFilter = () => ({ ...node(), type: '', frequency: { value: 0 }, Q: { value: 0 } });
    createBuffer = (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) });
    createOscillator = () => {
      const o = { ...node(), type: '', frequency: param(), start: (t: number) => started.push({ kind: 'tone', freq: o.frequency.setValueAtTime.mock.calls[0]![0], at: t }), stop: vi.fn() };
      return o;
    };
    createBufferSource = () => {
      const s = { ...node(), buffer: null, start: (t: number) => started.push({ kind: 'click', freq: 0, at: t }) };
      return s;
    };
  }
  return { FakeContext, started, created: () => created };
}

describe('sounds', () => {
  let fake: ReturnType<typeof fakeAudio>;
  beforeEach(() => {
    vi.resetModules();
    fake = fakeAudio();
    vi.stubGlobal('window', { AudioContext: fake.FakeContext });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('makes no sound, and no audio context, while off', async () => {
    const { sounds } = await import('./sounds');
    sounds.key();
    sounds.win(1);
    expect(fake.created()).toBe(0);
    expect(fake.started).toHaveLength(0);
  });

  it('times each tile sound to its colour change mid-flip', async () => {
    const { sounds } = await import('./sounds');
    sounds.setEnabled(true);
    sounds.reveal(['correct', 'present', 'absent', 'absent', 'correct'], 250, 500);
    expect(fake.started.map((s) => s.at)).toEqual([10.25, 10.5, 10.75, 11, 11.25]);
    expect(fake.started.map((s) => s.kind)).toEqual(['tone', 'tone', 'click', 'click', 'tone']);
    // Greens are higher than oranges.
    expect(fake.started[0]!.freq).toBeGreaterThan(fake.started[1]!.freq);
  });

  it('adds a sparkle to a one- or two-guess win', async () => {
    const { sounds } = await import('./sounds');
    sounds.setEnabled(true);
    sounds.win(4);
    const plain = fake.started.length;
    fake.started.length = 0;
    sounds.win(2);
    expect(fake.started.length).toBeGreaterThan(plain);
  });
});
