import { WORD_LENGTH, type Colour } from './scoring';

export interface ScoredGuess {
  guess: string;
  colours: Colour[];
}

const ordinal = (n: number) => ['1st', '2nd', '3rd', '4th', '5th'][n - 1];

/**
 * Hard mode: every revealed hint must be used in later guesses.
 * Green letters must stay in place; yellow (and green) letters must appear
 * at least as many times as they have been revealed in any single guess.
 * Returns an error message, or null if the guess is allowed.
 */
export function hardModeViolation(previous: ScoredGuess[], guess: string): string | null {
  for (const prev of previous) {
    for (let i = 0; i < WORD_LENGTH; i++) {
      if (prev.colours[i] === 'correct' && guess[i] !== prev.guess[i]) {
        return `${ordinal(i + 1)} letter must be ${prev.guess[i]!.toUpperCase()}`;
      }
    }
  }

  const required = new Map<string, number>();
  for (const prev of previous) {
    const counts = new Map<string, number>();
    prev.colours.forEach((c, i) => {
      if (c !== 'absent') counts.set(prev.guess[i]!, (counts.get(prev.guess[i]!) ?? 0) + 1);
    });
    for (const [letter, n] of counts) required.set(letter, Math.max(required.get(letter) ?? 0, n));
  }
  for (const [letter, n] of required) {
    const have = [...guess].filter((l) => l === letter).length;
    if (have < n) {
      return n === 1
        ? `Guess must contain ${letter.toUpperCase()}`
        : `Guess must contain ${n} ${letter.toUpperCase()}s`;
    }
  }
  return null;
}
