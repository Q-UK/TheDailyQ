import { MAX_GUESSES } from './scoring';
import { points } from './points';
import type { LeaderboardRow } from './leaderboard';

/** How today went across the company, from one player's point of view. */
export interface DayRecap {
  /** Players who have finished today's puzzle (including you). */
  finished: number;
  solved: number;
  /** Average guesses of those who solved it, to one decimal place. Null if nobody has. */
  averageGuesses: number | null;
  /** distribution[i] = players who solved it in i+1 guesses; lost = players who didn't. */
  distribution: number[];
  lost: number;
  /** Percentage of the other finishers you scored more than (0-100), null if you're the only one so far. */
  beatPercent: number | null;
  /** Other finishers with exactly your result. */
  sameResult: number;
}

/** @param rows today's finished games (leaderboard rows for one puzzle) */
export function dayRecap(rows: readonly LeaderboardRow[], userId: string): DayRecap | null {
  const me = rows.find((r) => r.userId === userId);
  if (!me) return null;
  const distribution = Array<number>(MAX_GUESSES).fill(0);
  let lost = 0;
  let winGuesses = 0;
  let beaten = 0;
  let same = 0;
  let others = 0;
  const myPoints = points(me);
  for (const r of rows) {
    if (r.won) {
      distribution[r.guessCount - 1]! += r.games;
      winGuesses += r.guessCount * r.games;
    } else lost += r.games;
    if (r.userId === userId) continue;
    others += r.games;
    const p = points(r);
    if (p < myPoints) beaten += r.games;
    if (r.won === me.won && (!r.won || r.guessCount === me.guessCount)) same += r.games;
  }
  const solved = distribution.reduce((a, b) => a + b, 0);
  return {
    finished: solved + lost,
    solved,
    averageGuesses: solved ? Math.round((winGuesses / solved) * 10) / 10 : null,
    distribution,
    lost,
    beatPercent: others ? Math.round((beaten / others) * 100) : null,
    sameResult: same,
  };
}
