import type { Colour } from '@qualco-wordle/engine';
import { Modal } from './Modal';
import { Tile } from './Tile';

function Example({ word, at, colour, highContrast, children }: { word: string; at: number; colour: Colour; highContrast: boolean; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <div className="flex gap-1">
        {[...word].map((l, i) => (
          <Tile key={i} size="sm" letter={l} colour={i === at ? colour : undefined} highContrast={highContrast} />
        ))}
      </div>
      <p className="mt-1 font-sans text-sm">{children}</p>
    </div>
  );
}

export function HelpModal({ highContrast, onClose }: { highContrast: boolean; onClose: () => void }) {
  return (
    <Modal title="How to play" onClose={onClose}>
      <div className="space-y-2 font-sans text-sm">
        <p>Guess the five-letter word in six tries. Each guess must be a real word, in <strong>UK spelling</strong>.</p>
        <p>After each guess, the tiles show how close you were:</p>
      </div>
      <Example word="crane" at={0} colour="correct" highContrast={highContrast}>
        <strong>C</strong> is in the word and in the right place.
      </Example>
      <Example word="pilot" at={1} colour="present" highContrast={highContrast}>
        <strong>I</strong> is in the word but in the wrong place.
      </Example>
      <Example word="vague" at={3} colour="absent" highContrast={highContrast}>
        <strong>U</strong> is not in the word.
      </Example>

      <h3 className="mt-5 font-heading font-bold text-q-blue dark:text-white">Points and streaks</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 font-sans text-sm">
        <li>6 points for solving in one guess, down to 1 point for six. No points for a miss.</li>
        <li>Your play streak counts days played in a row, win or lose. Your win streak counts wins in a row.</li>
        <li>A new puzzle every weekday at midnight UK time. Weekends and bank holidays are off and don't break streaks.</li>
        <li>Hard mode: any revealed hints must be used in later guesses. Choose it before your first guess.</li>
      </ul>
    </Modal>
  );
}
