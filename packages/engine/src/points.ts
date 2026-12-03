import { MAX_GUESSES } from './scoring';

/** 6 points for a win in 1 guess, down to 1 for a win in 6; 0 for a loss or no game. */
export function points(game: { won: boolean; guessCount: number } | null): number {
  if (!game || !game.won) return 0;
  return MAX_GUESSES + 1 - game.guessCount;
}
