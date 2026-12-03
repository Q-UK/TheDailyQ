import { MAX_GUESSES } from './scoring';
import { points } from './points';

export interface FinishedGame {
  puzzleNumber: number;
  won: boolean;
  guessCount: number;
}

export interface Streaks {
  /** Consecutive puzzle days played (win or lose), ending today or yesterday's puzzle. */
  currentPlay: number;
  bestPlay: number;
  /** Consecutive puzzle days won. */
  currentWin: number;
  bestWin: number;
}

export interface Stats extends Streaks {
  played: number;
  wins: number;
  winPercent: number;
  /** distribution[i] = wins in i+1 guesses. */
  distribution: number[];
  totalPoints: number;
}

/**
 * Puzzle numbers only count puzzle days, so consecutive numbers are
 * consecutive puzzle days: weekends and bank holidays never break a streak.
 *
 * @param latestPuzzle the latest puzzle on or before today (today.latestPuzzleNumber)
 * @param todayIsPuzzleDay whether latestPuzzle is today's puzzle. If so and it
 *   isn't finished yet, streaks run up to the previous puzzle and are still alive.
 */
export function streaks(games: FinishedGame[], latestPuzzle: number | null, todayIsPuzzleDay: boolean): Streaks {
  const byNumber = new Map(games.map((g) => [g.puzzleNumber, g]));

  let bestPlay = 0;
  let bestWin = 0;
  let play = 0;
  let win = 0;
  const numbers = [...byNumber.keys()].sort((a, b) => a - b);
  let prev: number | undefined;
  for (const n of numbers) {
    const consecutive = prev !== undefined && n === prev + 1;
    play = consecutive ? play + 1 : 1;
    win = byNumber.get(n)!.won ? (consecutive ? win + 1 : 1) : 0;
    bestPlay = Math.max(bestPlay, play);
    bestWin = Math.max(bestWin, win);
    prev = n;
  }

  let currentPlay = 0;
  let currentWin = 0;
  if (latestPuzzle !== null) {
    // Today's unfinished puzzle doesn't end a streak yet.
    const end = !byNumber.has(latestPuzzle) && todayIsPuzzleDay ? latestPuzzle - 1 : latestPuzzle;
    for (let n = end; byNumber.has(n); n--) currentPlay++;
    for (let n = end; byNumber.get(n)?.won; n--) currentWin++;
  }

  return { currentPlay, bestPlay, currentWin, bestWin };
}

export function stats(games: FinishedGame[], latestPuzzle: number | null, todayIsPuzzleDay: boolean): Stats {
  const wins = games.filter((g) => g.won);
  const distribution = Array<number>(MAX_GUESSES).fill(0);
  for (const g of wins) distribution[g.guessCount - 1]!++;
  return {
    ...streaks(games, latestPuzzle, todayIsPuzzleDay),
    played: games.length,
    wins: wins.length,
    winPercent: games.length ? Math.round((wins.length / games.length) * 100) : 0,
    distribution,
    totalPoints: games.reduce((sum, g) => sum + points(g), 0),
  };
}
