import { MAX_GUESSES, type Colour } from '@qualco-wordle/engine';
import type { GameView } from './api';

/** Spoiler-free share text: puzzle number, score and coloured squares, no letters. */
export function shareText(puzzleNumber: number, game: GameView, opts: { highContrast: boolean; dark: boolean }) {
  const squares: Record<Colour, string> = {
    correct: opts.highContrast ? '🟦' : '🟩',
    present: '🟧',
    absent: opts.dark ? '⬛' : '⬜',
  };
  const score = game.status === 'won' ? String(game.guesses.length) : 'X';
  const rows = game.guesses.map((g) => g.colours.map((c) => squares[c]).join(''));
  return [`The Daily Q #${puzzleNumber} ${score}/${MAX_GUESSES}${game.hardMode ? '*' : ''}`, '', ...rows].join('\n');
}
