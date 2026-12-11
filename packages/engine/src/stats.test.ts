import { describe, expect, it } from 'vitest';
import { puzzleNumber } from './calendar';
import { stats, streaks, type FinishedGame } from './stats';

const won = (puzzleNumber: number, guessCount = 4): FinishedGame => ({ puzzleNumber, won: true, guessCount });
const lost = (puzzleNumber: number): FinishedGame => ({ puzzleNumber, won: false, guessCount: 6 });

describe('streaks', () => {
  it('is zero with no games', () => {
    expect(streaks([], 5, true)).toEqual({ currentPlay: 0, bestPlay: 0, currentWin: 0, bestWin: 0 });
  });

  it('counts consecutive puzzle days played and won', () => {
    expect(streaks([won(1), won(2), won(3)], 3, true)).toEqual({ currentPlay: 3, bestPlay: 3, currentWin: 3, bestWin: 3 });
  });

  it("stays alive while today's puzzle isn't finished yet", () => {
    expect(streaks([won(1), won(2), won(3)], 4, true)).toMatchObject({ currentPlay: 3, currentWin: 3 });
  });

  it('resets both streaks after a missed puzzle day', () => {
    // played 1-3, missed 4, now on 5 (not yet played) -> streak ended at 4
    expect(streaks([won(1), won(2), won(3)], 5, true)).toMatchObject({ currentPlay: 0, currentWin: 0, bestPlay: 3 });
  });

  it('a loss keeps the play streak but resets the win streak', () => {
    expect(streaks([won(1), won(2), lost(3)], 3, true)).toEqual({ currentPlay: 3, bestPlay: 3, currentWin: 0, bestWin: 2 });
    expect(streaks([won(1), lost(2), won(3)], 3, true)).toMatchObject({ currentPlay: 3, currentWin: 1 });
  });

  it('weekends, bank holidays and the Christmas break do not break a streak', () => {
    // Thu 24 Dec (#9) then Mon 4 Jan (#10): the whole Christmas break in between
    const xmasEve = puzzleNumber('2026-12-24')!;
    const after = puzzleNumber('2027-01-04')!;
    expect(after).toBe(xmasEve + 1);
    // On Christmas Day there is no puzzle; latest is Christmas Eve's, already played
    expect(streaks([won(xmasEve - 1), won(xmasEve)], xmasEve, false)).toMatchObject({ currentPlay: 2 });
    expect(streaks([won(xmasEve - 1), won(xmasEve), won(after)], after, true)).toMatchObject({ currentPlay: 3 });
  });

  it("on a non-puzzle day, a missed latest puzzle ends the streak", () => {
    expect(streaks([won(7), won(8)], 9, false)).toMatchObject({ currentPlay: 0, bestPlay: 2 });
  });

  it('tracks the best streak separately from the current one', () => {
    const games = [won(1), won(2), won(3), won(4), /* missed 5 */ won(6), won(7)];
    expect(streaks(games, 7, true)).toEqual({ currentPlay: 2, bestPlay: 4, currentWin: 2, bestWin: 4 });
  });
});

describe('stats', () => {
  it('summarises games', () => {
    const s = stats([won(1, 3), won(2, 3), lost(3), won(4, 1)], 4, true);
    expect(s).toMatchObject({
      played: 4,
      wins: 3,
      winPercent: 75,
      distribution: [1, 0, 2, 0, 0, 0],
      totalPoints: 6 + 4 + 4 + 0,
    });
  });
});
