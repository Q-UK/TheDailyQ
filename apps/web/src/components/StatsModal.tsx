import { MAX_GUESSES, points, type DayRecap, type Stats } from '@qualco-wordle/engine';
import { useEffect, useState } from 'react';
import { api, type GameView, type Today } from '../lib/api';
import { countdown, londonMidnight, relativeDay } from '../lib/dates';
import { shareText } from '../lib/share';
import { DayRecapPanel } from './DayRecapPanel';
import { ShareIcon } from './icons';
import { Button, Modal } from './Modal';

interface Props {
  today: Today;
  game: GameView | null;
  highContrast: boolean;
  dark: boolean;
  toast: (t: string, ms?: number) => void;
  onLeaderboard: () => void;
  onClose: () => void;
}

function Figure({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="flex flex-col items-center text-center">
      <span className="font-heading text-3xl font-bold text-q-blue dark:text-white">{value}</span>
      <span className="font-sans text-xs leading-tight">{label}</span>
    </div>
  );
}

export function StatsModal({ today, game, highContrast, dark, toast, onLeaderboard, onClose }: Props) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(Date.now());
  const finished = game && game.status !== 'playing';

  const [recap, setRecap] = useState<DayRecap | null>(null);
  useEffect(() => {
    api.stats().then(setStats, () => setError(true));
    // The company's result for today is only available once you've finished.
    if (finished) api.recap().then(setRecap, () => setRecap(null));
  }, [game?.status, finished]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const share = async () => {
    if (!finished || today.puzzleNumber == null) return;
    const text = shareText(today.puzzleNumber, game, { highContrast, dark });
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast('Copied to clipboard');
      }
    } catch {
      toast("Couldn't share. Try again");
    }
  };

  const todayRow = game?.status === 'won' ? game.guesses.length : null;
  const maxBar = Math.max(1, ...(stats?.distribution ?? [1]));
  const nextAt = londonMidnight(today.nextPuzzleDate).getTime();

  return (
    <Modal title="Statistics" onClose={onClose}>
      {error && <p className="font-sans">Couldn't load your stats.</p>}
      {stats && (
        <>
          <div className="grid grid-cols-4 gap-2">
            <Figure value={stats.played} label="Played" />
            <Figure value={stats.winPercent} label="Win %" />
            <Figure value={stats.totalPoints} label="Points" />
            <Figure value={finished ? `+${points({ won: game.status === 'won', guessCount: game.guesses.length })}` : '–'} label="Today" />
          </div>

          {finished && recap && (
            <div className="mt-5">
              <DayRecapPanel recap={recap} game={game} highContrast={highContrast} />
            </div>
          )}

          <h3 className="mt-6 mb-2 font-heading font-bold text-q-blue dark:text-white">Streaks</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-md bg-q-mist p-3 dark:bg-q-night">
              <p className="font-sans text-xs font-bold uppercase tracking-wide">Play streak</p>
              <p className="font-heading text-2xl font-bold text-q-blue dark:text-white" data-testid="play-streak">
                🔥 {stats.currentPlay}
              </p>
              <p className="font-sans text-xs">Best {stats.bestPlay}</p>
            </div>
            <div className="rounded-md bg-q-mist p-3 dark:bg-q-night">
              <p className="font-sans text-xs font-bold uppercase tracking-wide">Win streak</p>
              <p className="font-heading text-2xl font-bold text-q-blue dark:text-white" data-testid="win-streak">
                🏆 {stats.currentWin}
              </p>
              <p className="font-sans text-xs">Best {stats.bestWin}</p>
            </div>
          </div>
          <p className="mt-2 font-sans text-xs">Play streak: puzzle days played in a row, win or lose. Weekends and bank holidays don't break a streak.</p>

          <h3 className="mt-6 mb-2 font-heading font-bold text-q-blue dark:text-white">Guess distribution</h3>
          <div className="space-y-1 font-sans text-sm">
            {Array.from({ length: MAX_GUESSES }, (_, i) => {
              const n = stats.distribution[i] ?? 0;
              const highlight = todayRow === i + 1;
              return (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-3 font-bold">{i + 1}</span>
                  <div
                    className={`min-w-6 rounded-sm px-2 py-0.5 text-right font-bold ${
                      highlight ? (highContrast ? 'bg-q-blue text-white' : 'bg-q-green text-q-ink') : 'bg-q-absent text-white dark:bg-q-absent-dark'
                    }`}
                    style={{ width: `${Math.max(7, (n / maxBar) * 100)}%` }}
                  >
                    {n}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {finished && (
        <div className="mt-6 flex items-center justify-between gap-4 border-t border-q-mist pt-4 dark:border-q-absent-dark">
          <div className="font-sans text-sm">
            <p className="font-bold">Next puzzle</p>
            <p>
              {today.testClock
                ? relativeDay(today.nextPuzzleDate, today.date)
                : today.nextPuzzleDate === today.date
                  ? 'now'
                  : nextAt - now < 24 * 3_600_000
                    ? `in ${countdown(nextAt - now)}`
                    : relativeDay(today.nextPuzzleDate, today.date)}
            </p>
          </div>
          <Button onClick={share}>
            Share <ShareIcon />
          </Button>
        </div>
      )}
      <button
        type="button"
        onClick={onLeaderboard}
        className="mt-4 w-full rounded-md border-2 border-q-blue py-2 font-sans font-bold text-q-blue hover:bg-q-mist dark:border-white dark:text-white dark:hover:bg-q-night"
      >
        See the leaderboard
      </button>
    </Modal>
  );
}
