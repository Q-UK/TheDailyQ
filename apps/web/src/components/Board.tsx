import { MAX_GUESSES, WORD_LENGTH, type Colour } from '@qualco-wordle/engine';
import { FLIP_STEP_MS, Tile } from './Tile';

interface BoardProps {
  guesses: { word: string; colours: Colour[] }[];
  input: string;
  highContrast: boolean;
  /** Index of the row currently flipping, if any. */
  revealRow: number | null;
  /** A guess is being checked or revealed (input is locked). */
  busy?: boolean;
  bounceRow: number | null;
  /** True briefly to shake the input row (invalid guess). */
  shake: boolean;
}

export function Board({ guesses, input, highContrast, revealRow, bounceRow, shake, busy = false }: BoardProps) {
  return (
    <div className="grid w-full max-w-[330px] grid-rows-6 gap-1.5" aria-label="Guesses" aria-busy={busy} data-busy={busy}>
      {Array.from({ length: MAX_GUESSES }, (_, r) => {
        const guess = guesses[r];
        const isInput = r === guesses.length;
        return (
          // Stable keys: the typed row becomes the revealed row in place, so
          // the colour transition (delayed to mid-flip) actually animates.
          <div
            key={r}
            className={`grid grid-cols-5 gap-1.5 ${isInput && shake ? 'animate-shake' : ''}`}
          >
            {Array.from({ length: WORD_LENGTH }, (_, i) => {
              if (guess) {
                return (
                  <Tile
                    key={i}
                    letter={guess.word[i]}
                    colour={guess.colours[i]}
                    highContrast={highContrast}
                    animation={r === revealRow ? 'flip' : r === bounceRow ? 'bounce' : undefined}
                    delay={i * (r === bounceRow ? 100 : FLIP_STEP_MS)}
                  />
                );
              }
              const letter = isInput ? input[i] : undefined;
              return (
                <Tile
                  key={i}
                  letter={letter}
                  highContrast={highContrast}
                  animation={letter && i === input.length - 1 ? 'pop' : undefined}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
