import type { Colour } from '@qualco-wordle/engine';

const RANK: Record<Colour, number> = { absent: 0, present: 1, correct: 2 };

/** Best-known colour for each letter, for the on-screen keyboard. */
export function letterStates(guesses: { word: string; colours: Colour[] }[]): Map<string, Colour> {
  const states = new Map<string, Colour>();
  for (const g of guesses) {
    [...g.word].forEach((letter, i) => {
      const c = g.colours[i]!;
      const prev = states.get(letter);
      if (!prev || RANK[c] > RANK[prev]) states.set(letter, c);
    });
  }
  return states;
}
