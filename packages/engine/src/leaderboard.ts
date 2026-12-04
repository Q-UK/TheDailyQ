import { addDays, isPuzzleDay, nextPuzzleDay, puzzleNumber, today, type IsoDate } from './calendar';
import { points } from './points';

export const LEADERBOARD_RANGES = ['day', 'week', 'month', 'all'] as const;
export type LeaderboardRange = (typeof LEADERBOARD_RANGES)[number];

export interface PuzzleRange {
  /** First and last puzzle numbers included (inclusive). */
  from: number;
  to: number;
}

/**
 * The puzzles a leaderboard covers, up to and including today's.
 * - day: today's puzzle, or the most recent one on weekends and bank holidays
 * - week: Monday to Sunday (London) of the current week
 * - month: the current calendar month
 * - all: every puzzle since launch
 * Null when there are no puzzles yet in the range (e.g. before launch).
 */
export function leaderboardPuzzles(range: LeaderboardRange, now: Date): PuzzleRange | null {
  const t = today(now);
  const to = t.latestPuzzleNumber;
  if (to === null) return null;
  let start: IsoDate;
  switch (range) {
    case 'day':
      return { from: to, to };
    case 'all':
      return { from: 1, to };
    case 'week': {
      const weekday = (new Date(`${t.date}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
      start = addDays(t.date, -weekday);
      break;
    }
    case 'month':
      start = `${t.date.slice(0, 7)}-01`;
      break;
  }
  const first = nextPuzzleDay(start);
  if (first > t.date) return null;
  return { from: puzzleNumber(first)!, to };
}

/** Puzzles dated in a calendar month ('YYYY-MM'), or null if it has none (e.g. before launch). */
export function monthPuzzles(month: string): PuzzleRange | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new RangeError(`Invalid month ${month}`);
  const first = nextPuzzleDay(`${month}-01`);
  if (first.slice(0, 7) !== month) return null;
  const [y, m] = month.split('-').map(Number) as [number, number];
  let last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); // last day of the month
  while (!isPuzzleDay(last)) last = addDays(last, -1);
  return { from: puzzleNumber(first)!, to: puzzleNumber(last)! };
}

/** Finished games grouped by user and result (what the store returns). */
export interface LeaderboardRow {
  userId: string;
  name: string;
  won: boolean;
  guessCount: number;
  /** Number of games with this result. */
  games: number;
}

export interface LeaderboardEntry {
  /** Shared by players on equal points (1, 2, 2, 4). */
  rank: number;
  userId: string;
  name: string;
  points: number;
  played: number;
  won: number;
  /** Mean guesses over won games, 1 decimal place; null with no wins. */
  averageGuesses: number | null;
}

/**
 * Ranks players by total points (a loss or a missed day scores 0). Ties on
 * points share a rank; within a tie, more wins come first, then name.
 * (With equal points and wins, average guesses are equal too.)
 */
export function rankLeaderboard(rows: readonly LeaderboardRow[]): LeaderboardEntry[] {
  const byUser = new Map<string, { name: string; points: number; played: number; won: number; winGuesses: number }>();
  for (const r of rows) {
    const e = byUser.get(r.userId) ?? { name: r.name, points: 0, played: 0, won: 0, winGuesses: 0 };
    e.points += points({ won: r.won, guessCount: r.guessCount }) * r.games;
    e.played += r.games;
    if (r.won) {
      e.won += r.games;
      e.winGuesses += r.guessCount * r.games;
    }
    byUser.set(r.userId, e);
  }

  const entries = [...byUser].map(([userId, e]) => ({
    rank: 0,
    userId,
    name: e.name,
    points: e.points,
    played: e.played,
    won: e.won,
    averageGuesses: e.won ? Math.round((e.winGuesses / e.won) * 10) / 10 : null,
  }));
  entries.sort(
    (a, b) =>
      b.points - a.points ||
      b.won - a.won ||
      a.name.localeCompare(b.name),
  );
  entries.forEach((e, i) => {
    e.rank = i > 0 && entries[i - 1]!.points === e.points ? entries[i - 1]!.rank : i + 1;
  });
  return entries;
}
