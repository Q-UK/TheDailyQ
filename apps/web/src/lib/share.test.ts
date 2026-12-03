import { describe, expect, it } from 'vitest';
import { londonMidnight, longDate, relativeDay } from './dates';
import { letterStates } from './letters';
import { shareText } from './share';

describe('shareText', () => {
  const game = {
    status: 'won' as const,
    hardMode: true,
    guesses: [
      { word: 'slate', colours: ['absent', 'absent', 'present', 'absent', 'correct'] as const },
      { word: 'crane', colours: ['correct', 'correct', 'correct', 'correct', 'correct'] as const },
    ].map((g) => ({ ...g, colours: [...g.colours] })),
  };

  it('has the number, score, hard-mode star and squares but no letters', () => {
    const text = shareText(12, game, { highContrast: false, dark: false });
    expect(text).toBe('The Daily Q #12 2/6*\n\n⬜⬜🟧⬜🟩\n🟩🟩🟩🟩🟩');
    expect(text).not.toMatch(/crane|slate/i);
  });

  it('uses blue for correct in high contrast, and X for a loss', () => {
    const text = shareText(3, { ...game, status: 'lost', hardMode: false }, { highContrast: true, dark: true });
    expect(text.split('\n')[0]).toBe('The Daily Q #3 X/6');
    expect(text).toContain('⬛⬛🟧⬛🟦');
  });
});

describe('letterStates', () => {
  it('keeps the best colour seen for each letter', () => {
    const s = letterStates([
      { word: 'crate', colours: ['present', 'absent', 'absent', 'absent', 'absent'] },
      { word: 'cloud', colours: ['correct', 'absent', 'absent', 'absent', 'absent'] },
    ]);
    expect(s.get('c')).toBe('correct');
    expect(s.get('r')).toBe('absent');
    expect(s.has('z')).toBe(false);
  });
});

describe('dates', () => {
  it('formats long dates', () => {
    expect(longDate('2027-01-04')).toBe('Monday 4 January');
  });
  it('finds London midnight in GMT and BST', () => {
    expect(londonMidnight('2026-12-15').toISOString()).toBe('2026-12-15T00:00:00.000Z');
    expect(londonMidnight('2027-06-15').toISOString()).toBe('2027-06-14T23:00:00.000Z');
  });
  it('describes the next puzzle day', () => {
    expect(relativeDay('2026-12-15', '2026-12-14')).toBe('tomorrow');
    expect(relativeDay('2026-12-29', '2026-12-24')).toBe('on Tuesday 29 December');
  });
});
