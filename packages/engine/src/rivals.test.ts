import { describe, expect, it } from 'vitest';
import { headToHead } from './rivals';

const win = (puzzleNumber: number, guessCount: number) => ({ puzzleNumber, won: true, guessCount });
const loss = (puzzleNumber: number) => ({ puzzleNumber, won: false, guessCount: 6 });

describe('headToHead', () => {
  it('scores each day by points; missed days and losses score 0', () => {
    const me = [win(1, 3), win(2, 2), loss(3), win(5, 4)];
    const them = [win(1, 4), win(2, 2), win(3, 6), win(4, 1)];
    const h = headToHead(me, them, 1, 5, null);
    expect(h).toMatchObject({ won: 2, drawn: 1, lost: 2, myPoints: 4 + 5 + 0 + 3, theirPoints: 3 + 5 + 1 + 6 });
    expect(h.recent.map((r) => [r.puzzleNumber, r.result])).toEqual([
      [5, 'won'], // they missed it
      [4, 'lost'], // I missed it
      [3, 'lost'],
      [2, 'drawn'],
      [1, 'won'],
    ]);
  });

  it('skips days neither played, and days outside the range', () => {
    const h = headToHead([win(1, 1), win(4, 2)], [win(4, 3)], 2, 6, null);
    expect(h).toMatchObject({ won: 1, drawn: 0, lost: 0 });
  });

  it("only counts today's puzzle once both have finished", () => {
    expect(headToHead([win(7, 2)], [], 7, 7, 7)).toMatchObject({ won: 0, lost: 0, drawn: 0 });
    expect(headToHead([win(7, 2)], [win(7, 3)], 7, 7, 7)).toMatchObject({ won: 1 });
    // Once the day is over, a missed game counts as 0.
    expect(headToHead([win(7, 2)], [], 7, 7, null)).toMatchObject({ won: 1 });
  });

  it('keeps the five most recent days', () => {
    const me = Array.from({ length: 8 }, (_, i) => win(i + 1, 3));
    expect(headToHead(me, [], 1, 8, null).recent.map((r) => r.puzzleNumber)).toEqual([8, 7, 6, 5, 4]);
  });
});
