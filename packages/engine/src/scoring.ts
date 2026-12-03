export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

export type Colour = 'correct' | 'present' | 'absent';

/**
 * Scores a guess against the answer (both lowercase, WORD_LENGTH letters).
 * Two passes so repeated letters are handled properly:
 *  1. mark exact matches and count the answer's leftover letters;
 *  2. mark a letter 'present' only while unmatched copies remain.
 */
export function score(guess: string, answer: string): Colour[] {
  if (guess.length !== WORD_LENGTH || answer.length !== WORD_LENGTH) {
    throw new RangeError('Guess and answer must both be 5 letters');
  }
  const result: Colour[] = Array(WORD_LENGTH).fill('absent');
  const leftover = new Map<string, number>();

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === answer[i]) result[i] = 'correct';
    else leftover.set(answer[i]!, (leftover.get(answer[i]!) ?? 0) + 1);
  }
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (result[i] === 'correct') continue;
    const left = leftover.get(guess[i]!) ?? 0;
    if (left > 0) {
      result[i] = 'present';
      leftover.set(guess[i]!, left - 1);
    }
  }
  return result;
}

export const isWin = (colours: Colour[]) => colours.every((c) => c === 'correct');
