import type { Colour } from '@qualco-wordle/engine';

export const FLIP_STEP_MS = 250;
export const FLIP_MS = 500;

export function colourClasses(colour: Colour, highContrast: boolean) {
  switch (colour) {
    case 'correct':
      return highContrast ? 'bg-q-blue border-q-blue text-white' : 'bg-q-green border-q-green text-q-ink';
    case 'present':
      return 'bg-q-orange border-q-orange text-q-ink';
    case 'absent':
      return 'bg-q-absent border-q-absent text-white dark:bg-q-absent-dark dark:border-q-absent-dark';
  }
}

const COLOUR_NAMES: Record<Colour, string> = { correct: 'correct', present: 'in the word, wrong place', absent: 'not in the word' };

interface TileProps {
  letter?: string;
  colour?: Colour;
  highContrast: boolean;
  /** 'flip' reveals the colour after `delay` ms; 'pop' on typing; 'bounce' on a win. */
  animation?: 'flip' | 'pop' | 'bounce';
  delay?: number;
  size?: 'lg' | 'md' | 'sm';
}

export function Tile({ letter, colour, highContrast, animation, delay = 0, size = 'lg' }: TileProps) {
  const filled = Boolean(letter);
  const face = colour
    ? colourClasses(colour, highContrast)
    : filled
      ? 'border-q-slate dark:border-q-absent text-q-ink dark:text-white'
      : 'border-q-mist dark:border-q-absent-dark';
  const anim =
    animation === 'flip' ? 'animate-flip' : animation === 'pop' ? 'animate-pop' : animation === 'bounce' ? 'animate-bounce-tile' : '';

  return (
    <div
      role="img"
      aria-label={letter ? `${letter.toUpperCase()}${colour ? `, ${COLOUR_NAMES[colour]}` : ''}` : 'empty'}
      className={`flex aspect-square items-center justify-center border-2 font-heading font-extrabold uppercase select-none ${
        size === 'lg' ? 'w-full text-3xl' : size === 'md' ? 'h-11 w-11 rounded-md text-2xl sm:h-12 sm:w-12' : 'h-9 w-9 text-lg'
      } ${face} ${anim}`}
      style={
        animation === 'flip'
          ? // Colour changes at the midpoint of the flip.
            { animationDelay: `${delay}ms`, transition: `background-color 0s, border-color 0s, color 0s`, transitionDelay: `${delay + FLIP_MS / 2}ms` }
          : animation === 'bounce'
            ? { animationDelay: `${delay}ms` }
            : undefined
      }
    >
      {letter}
    </div>
  );
}
