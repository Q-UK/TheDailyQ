import { describe, expect, it } from 'vitest';
import { isWin, score, type Colour } from './scoring';
import { hardModeViolation } from './hardMode';
import { points } from './points';

const code = (cs: Colour[]) => cs.map((c) => ({ correct: 'G', present: 'Y', absent: '-' })[c]).join('');

describe('score', () => {
  // G = green (correct), Y = yellow (present), - = grey (absent). Worked by hand.
  it.each([
    ['crane', 'crane', 'GGGGG'],
    ['brick', 'crane', '-G-Y-'],
    ['nacre', 'crane', 'YYYYG'],
    // more copies in the guess than the answer: extras are grey
    ['speed', 'abide', '--Y-Y'],
    ['eerie', 'theme', 'Y---G'],
    ['lolly', 'hello', '-YGG-'],
    ['allee', 'level', '-YYGY'],
  ])('%s vs %s → %s', (guess, answer, expected) => {
    expect(code(score(guess, answer))).toBe(expected);
  });

  it('a green uses up the letter before any yellows are given', () => {
    // CRANE has one E, matched green at the end, so the earlier E's are grey
    expect(code(score('eerie', 'crane'))).toBe('--Y-G');
  });

  it('rejects wrong lengths', () => {
    expect(() => score('cat', 'crane')).toThrow();
  });

  it('isWin', () => {
    expect(isWin(score('crane', 'crane'))).toBe(true);
    expect(isWin(score('crank', 'crane'))).toBe(false);
  });
});

describe('hard mode', () => {
  const played = (guess: string, answer: string) => ({ guess, colours: score(guess, answer) });

  it('allows anything on the first guess', () => {
    expect(hardModeViolation([], 'xxxxx')).toBeNull();
  });

  it('requires greens to stay in place', () => {
    const prev = [played('crane', 'crate')]; // c r a _ e green
    expect(hardModeViolation(prev, 'crake')).toBeNull();
    expect(hardModeViolation(prev, 'trace')).toBe('1st letter must be C');
  });

  it('requires yellows to be reused', () => {
    const prev = [played('stare', 'roast')]; // s t a r yellow
    expect(hardModeViolation(prev, 'roast')).toBeNull();
    expect(hardModeViolation(prev, 'toast')).toBe('Guess must contain R');
  });

  it('counts repeated revealed letters', () => {
    const prev = [played('geese', 'sleep')]; // '-YGY-': two E's (green + yellow) and an S
    expect(hardModeViolation(prev, 'sleep')).toBeNull();
    expect(hardModeViolation(prev, 'pleas')).toBe('Guess must contain 2 Es');
  });
});

describe('points', () => {
  it('scores 6 for one guess down to 1 for six', () => {
    expect([1, 2, 3, 4, 5, 6].map((guessCount) => points({ won: true, guessCount }))).toEqual([6, 5, 4, 3, 2, 1]);
  });
  it('scores 0 for a loss or a missed day', () => {
    expect(points({ won: false, guessCount: 6 })).toBe(0);
    expect(points(null)).toBe(0);
  });
});
