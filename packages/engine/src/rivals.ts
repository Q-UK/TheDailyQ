import { points } from './points';
import type { FinishedGame } from './stats';

export type DayResult = 'won' | 'drawn' | 'lost';

export interface HeadToHead {
  won: number;
  drawn: number;
  lost: number;
  /** Total points over the counted days. */
  myPoints: number;
  theirPoints: number;
  /** Most recent counted days, newest first (up to 5). */
  recent: { puzzleNumber: number; result: DayResult; mine: number; theirs: number }[];
}

/**
 * Compares two players' games over puzzles from..to, from "my" side. Each day
 * the higher score wins (a loss or a missed day scores 0). A day counts once
 * it's over, or once both have finished it; days neither played are skipped.
 *
 * @param openPuzzle today's puzzle, still being played (null on days off)
 */
export function headToHead(
  mine: readonly FinishedGame[],
  theirs: readonly FinishedGame[],
  from: number,
  to: number,
  openPuzzle: number | null,
): HeadToHead {
  const byPuzzle = (games: readonly FinishedGame[]) => new Map(games.map((g) => [g.puzzleNumber, g]));
  const a = byPuzzle(mine);
  const b = byPuzzle(theirs);
  const h: HeadToHead = { won: 0, drawn: 0, lost: 0, myPoints: 0, theirPoints: 0, recent: [] };

  for (let n = to; n >= from; n--) {
    const ga = a.get(n);
    const gb = b.get(n);
    if (!ga && !gb) continue;
    if (n === openPuzzle && !(ga && gb)) continue; // today, until both have finished
    const pa = points(ga ?? null);
    const pb = points(gb ?? null);
    const result: DayResult = pa > pb ? 'won' : pa < pb ? 'lost' : 'drawn';
    h[result]++;
    h.myPoints += pa;
    h.theirPoints += pb;
    if (h.recent.length < 5) h.recent.push({ puzzleNumber: n, result, mine: pa, theirs: pb });
  }
  return h;
}
