import { MAX_GUESSES, type DayRecap } from '@qualco-wordle/engine';
import type { GameView } from '../lib/api';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function headline(r: DayRecap, game: GameView) {
  if (r.beatPercent === null) return game.status === 'won' ? "You're the first to finish today 🎉" : "You're the first to finish today";
  if (game.status === 'lost') return r.lost > 1 ? `A tough one: ${plural(r.lost - 1, 'colleague')} missed it too` : 'A tough one today';
  if (r.beatPercent >= 50) return `You beat ${r.beatPercent}% of colleagues today`;
  return `Solved in ${game.guesses.length}`;
}

/** "Today at Qualco": the company's result for today's puzzle, after you've finished it. */
export function DayRecapPanel({ recap: r, game, highContrast }: { recap: DayRecap; game: GameView; highContrast: boolean }) {
  const mine = game.status === 'won' ? game.guesses.length - 1 : MAX_GUESSES;
  const rows = [...r.distribution, r.lost];
  const max = Math.max(1, ...rows);
  const same =
    r.sameResult > 0 &&
    (game.status === 'won'
      ? `${plural(r.sameResult, 'colleague')} also got it in ${game.guesses.length}.`
      : null);

  return (
    <section aria-label="Today at Qualco" data-testid="day-recap" className="rounded-md border border-q-mist p-3 dark:border-q-absent-dark">
      <h3 className="font-heading font-bold text-q-blue dark:text-white">Today at Qualco</h3>
      <p className="mt-1 font-heading text-lg font-bold text-q-ink dark:text-white">{headline(r, game)}</p>
      <p className="font-sans text-sm">
        {r.solved} of {plural(r.finished, 'player')} solved it
        {r.averageGuesses !== null && <>, in {r.averageGuesses} guesses on average</>}.{same && <> {same}</>}
      </p>
      <div className="mt-3 flex h-20 items-end gap-1.5" aria-hidden="true">
        {rows.map((n, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <span className="font-sans text-[10px] leading-none">{n || ''}</span>
            <div
              className={`w-full rounded-t-sm ${
                i === mine ? (highContrast ? 'bg-q-blue' : 'bg-q-green') : i === MAX_GUESSES ? 'bg-q-red/70' : 'bg-q-slate/60'
              }`}
              style={{ height: `${Math.max(3, (n / max) * 56)}px` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5 font-sans text-[10px] font-bold" aria-hidden="true">
        {rows.map((_, i) => (
          <span key={i} className="flex-1 text-center">
            {i === MAX_GUESSES ? 'X' : i + 1}
          </span>
        ))}
      </div>
    </section>
  );
}
