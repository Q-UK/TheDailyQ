import { BANK_HOLIDAYS, LAUNCH_DATE, isChristmasBreak } from '@qualco-wordle/engine';
import type { Today } from '../lib/api';
import { longDate, relativeDay } from '../lib/dates';
import { Button } from './Modal';

export function NoPuzzle({ today, onStats }: { today: Today; onStats: () => void }) {
  const beforeLaunch = today.date < LAUNCH_DATE;
  const reason = beforeLaunch
    ? `QWordle launches on ${longDate(LAUNCH_DATE)}.`
    : isChristmasBreak(today.date)
      ? "QWordle is taking a Christmas break. Merry Christmas!"
      : BANK_HOLIDAYS.has(today.date)
      ? "It's a bank holiday, so there's no puzzle today."
      : "It's the weekend, so there's no puzzle today.";

  return (
    <div className="mx-auto flex max-w-sm flex-1 flex-col items-center justify-center gap-4 px-6 text-center" data-testid="no-puzzle">
      <p className="font-heading text-2xl font-bold text-q-blue dark:text-white">{beforeLaunch ? 'Coming soon' : isChristmasBreak(today.date) ? 'Christmas break' : 'Day off'}</p>
      <p className="font-sans">{reason}</p>
      <p className="font-sans">
        The next puzzle is <strong>{relativeDay(today.nextPuzzleDate, today.date)}</strong>.
      </p>
      {!beforeLaunch && <p className="font-sans text-sm">Don't worry, your streak is safe.</p>}
      {!beforeLaunch && <Button onClick={onStats}>See your stats</Button>}
    </div>
  );
}
