import { describe, expect, it } from 'vitest';
import { leaderboardPuzzles, monthPuzzles, rankLeaderboard, type LeaderboardRow } from './leaderboard';
import { puzzleNumber } from './calendar';

// 09:00 London on the given date (GMT in winter).
const at = (date: string, time = '09:00:00Z') => new Date(`${date}T${time}`);

describe('leaderboardPuzzles', () => {
  it('is empty before launch', () => {
    for (const r of ['day', 'week', 'month', 'all'] as const) expect(leaderboardPuzzles(r, at('2026-12-11'))).toBeNull();
  });

  it('day is today, or the last puzzle on a weekend', () => {
    expect(leaderboardPuzzles('day', at('2026-12-16'))).toEqual({ from: 3, to: 3 });
    expect(leaderboardPuzzles('day', at('2026-12-19'))).toEqual({ from: 5, to: 5 }); // Saturday -> Friday 18th
  });

  it('week runs Monday to Sunday', () => {
    // Mon 14 Dec = #1 ... Fri 18 Dec = #5; Mon 21 Dec = #6
    expect(leaderboardPuzzles('week', at('2026-12-17'))).toEqual({ from: 1, to: 4 });
    expect(leaderboardPuzzles('week', at('2026-12-20'))).toEqual({ from: 1, to: 5 }); // Sunday
    expect(leaderboardPuzzles('week', at('2026-12-21'))).toEqual({ from: 6, to: 6 });
  });

  it('week skips a bank holiday Monday', () => {
    // Easter 2027: Mon 29 Mar is a bank holiday.
    const tue = puzzleNumber('2027-03-30')!;
    expect(leaderboardPuzzles('week', at('2027-03-29'))).toBeNull();
    expect(leaderboardPuzzles('week', at('2027-03-30'))).toEqual({ from: tue, to: tue });
  });

  it('month starts at the first puzzle of the month', () => {
    // The Christmas break runs 25 Dec to 3 Jan; the first January puzzle is Mon 4 Jan = #10
    expect(leaderboardPuzzles('month', at('2026-12-31'))).toEqual({ from: 1, to: 9 });
    expect(leaderboardPuzzles('month', at('2027-01-03'))).toBeNull();
    expect(leaderboardPuzzles('month', at('2027-01-05'))).toEqual({ from: 10, to: 11 });
  });

  it('all covers every puzzle since launch', () => {
    expect(leaderboardPuzzles('all', at('2027-01-05'))).toEqual({ from: 1, to: 11 });
  });

  it('uses London time at midnight', () => {
    // 23:30 UTC on Sun 13 Dec is still Sunday in London (GMT).
    expect(leaderboardPuzzles('day', at('2026-12-13', '23:30:00Z'))).toBeNull();
    expect(leaderboardPuzzles('day', at('2026-12-14', '00:00:00Z'))).toEqual({ from: 1, to: 1 });
  });
});

const row = (userId: string, won: boolean, guessCount: number, games = 1): LeaderboardRow => ({
  userId,
  name: userId,
  won,
  guessCount,
  games,
});

describe('rankLeaderboard', () => {
  it('sums points, counting losses as played with 0 points', () => {
    const [a] = rankLeaderboard([row('ann', true, 3, 2), row('ann', false, 6), row('ann', true, 1)]);
    expect(a).toEqual({ rank: 1, userId: 'ann', name: 'ann', points: 4 * 2 + 0 + 6, played: 4, won: 3, averageGuesses: 2.3 });
  });

  it('orders by points and shares ranks on ties', () => {
    const board = rankLeaderboard([
      row('cat', true, 4), // 3
      row('ann', true, 2), // 5
      row('bob', true, 4), // 3
      row('dan', false, 6), // 0
    ]);
    expect(board.map((e) => [e.rank, e.userId])).toEqual([
      [1, 'ann'],
      [2, 'bob'],
      [2, 'cat'],
      [4, 'dan'],
    ]);
  });

  it('within a tie, more wins come first, then name', () => {
    const board = rankLeaderboard([
      row('zed', true, 1), // 6 points, 1 win
      row('bob', true, 4, 2), // 6 points, 2 wins
      row('amy', true, 4, 2), // 6 points, 2 wins
    ]);
    expect(board.map((e) => e.userId)).toEqual(['amy', 'bob', 'zed']);
    expect(board.every((e) => e.rank === 1)).toBe(true);
  });

  it('has no average for players without a win', () => {
    expect(rankLeaderboard([row('dan', false, 6)])[0]!.averageGuesses).toBeNull();
  });
});

describe('monthPuzzles', () => {
  it('covers the puzzle days of a month', () => {
    // Dec 2026: launch Mon 14th (#1) to Thu 24th (#9), then the Christmas break.
    expect(monthPuzzles('2026-12')).toEqual({ from: 1, to: 9 });
    // Jan 2027: the break ends on the 3rd; first puzzle Mon 4th (#10).
    expect(monthPuzzles('2027-01')).toEqual({ from: 10, to: 29 }); // to Fri 29th
  });

  it('is null before launch and rejects bad input', () => {
    expect(monthPuzzles('2026-11')).toBeNull();
    expect(() => monthPuzzles('2026-13')).toThrow();
  });
});
