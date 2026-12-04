import { describe, expect, it } from 'vitest';
import { dayRecap } from './recap';

const row = (userId: string, won: boolean, guessCount: number) => ({ userId, name: userId, won, guessCount, games: 1 });

describe('dayRecap', () => {
  it('is null until you have finished', () => {
    expect(dayRecap([row('a', true, 3)], 'me')).toBeNull();
  });

  it('counts the company result and how you compare', () => {
    const r = dayRecap([row('me', true, 3), row('a', true, 2), row('b', true, 3), row('c', true, 5), row('d', false, 6)], 'me')!;
    expect(r).toEqual({
      finished: 5,
      solved: 4,
      averageGuesses: 3.3,
      distribution: [0, 1, 2, 0, 1, 0],
      lost: 1,
      beatPercent: 50, // beat c and d, not a or b (b is equal)
      sameResult: 1,
    });
  });

  it('handles being first, and losing', () => {
    expect(dayRecap([row('me', true, 4)], 'me')).toMatchObject({ finished: 1, beatPercent: null, sameResult: 0 });
    expect(dayRecap([row('me', false, 6), row('a', false, 6)], 'me')).toMatchObject({ averageGuesses: null, beatPercent: 0, sameResult: 1 });
  });
});
