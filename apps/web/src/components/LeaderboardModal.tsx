import { MAX_GUESSES, type LeaderboardRange } from '@qualco-wordle/engine';
import { useEffect, useState } from 'react';
import { api, type Leaderboard, type LeaderboardEntry } from '../lib/api';
import { Modal } from './Modal';

const TABS: { range: LeaderboardRange; label: string }[] = [
  { range: 'day', label: 'Today' },
  { range: 'week', label: 'Week' },
  { range: 'month', label: 'Month' },
  { range: 'all', label: 'All time' },
];

const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmt = (iso: string) => shortDate.format(new Date(`${iso}T12:00:00Z`));

function period(b: Leaderboard): string {
  if (!b.from || !b.to) return 'No puzzles yet';
  const span = b.from === b.to ? fmt(b.from) : `${fmt(b.from)} – ${fmt(b.to)}`;
  return `${span} · ${b.players} ${b.players === 1 ? 'player' : 'players'}`;
}

/** Day: "3/6" or "X/6". Longer ranges: games won of played. */
function detail(e: LeaderboardEntry, range: LeaderboardRange): string {
  if (range === 'day') return e.won ? `${e.averageGuesses}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
  return `${e.won}/${e.played} won`;
}

function Row({ e, range }: { e: LeaderboardEntry; range: LeaderboardRange }) {
  return (
    <li
      className={`flex items-center gap-3 rounded-md px-3 py-2 font-sans ${
        e.me ? 'bg-q-sky/15 font-bold ring-2 ring-q-sky dark:bg-q-sky/20' : 'odd:bg-q-mist/60 dark:odd:bg-q-night'
      }`}
      data-testid={e.me ? 'leaderboard-me' : undefined}
    >
      <span className="w-6 text-right font-heading font-bold text-q-slate">{e.rank}</span>
      <span className="min-w-0 flex-1 truncate text-q-ink dark:text-white">
        {e.name}
        {e.me && <span className="ml-1 font-normal text-q-slate">(you)</span>}
      </span>
      <span className="text-xs whitespace-nowrap">{detail(e, range)}</span>
      <span className="w-10 text-right font-heading text-lg font-bold text-q-blue dark:text-white">{e.points}</span>
    </li>
  );
}

export function LeaderboardModal({ onClose }: { onClose: () => void }) {
  const [range, setRange] = useState<LeaderboardRange>('day');
  const [boards, setBoards] = useState<Partial<Record<LeaderboardRange, Leaderboard>>>({});
  const [error, setError] = useState(false);
  const board = boards[range];

  useEffect(() => {
    if (boards[range]) return;
    setError(false);
    api.leaderboard(range).then(
      (b) => setBoards((all) => ({ ...all, [range]: b })),
      () => setError(true),
    );
  }, [range, boards]);

  const meShown = board?.entries.some((e) => e.me);

  return (
    <Modal title="Leaderboard" onClose={onClose}>
      <div role="tablist" aria-label="Period" className="mb-3 grid grid-cols-4 overflow-hidden rounded-md border-2 border-q-blue dark:border-q-slate">
        {TABS.map((t) => (
          <button
            key={t.range}
            type="button"
            role="tab"
            aria-selected={range === t.range}
            onClick={() => setRange(t.range)}
            className={`py-1.5 font-sans text-sm font-bold ${
              range === t.range ? 'bg-q-blue text-white' : 'text-q-blue hover:bg-q-mist dark:text-white dark:hover:bg-q-night'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="font-sans">Couldn't load the leaderboard.</p>}
      {!error && !board && <p className="font-sans">Loading…</p>}
      {board && (
        <div role="tabpanel">
          <p className="mb-3 font-sans text-xs text-q-slate">{period(board)}</p>
          {board.entries.length === 0 ? (
            <p className="py-6 text-center font-sans">
              {board.from ? 'Nobody has finished a puzzle yet. Be the first!' : 'The leaderboard starts on launch day.'}
            </p>
          ) : (
            <ol className="space-y-1" aria-label="Rankings">
              {board.entries.map((e, i) => (
                <Row key={i} e={e} range={range} />
              ))}
              {board.me && !meShown && (
                <>
                  <li aria-hidden="true" className="text-center text-q-slate">⋯</li>
                  <Row e={board.me} range={range} />
                </>
              )}
            </ol>
          )}
          {!board.me && board.entries.length > 0 && (
            <p className="mt-3 text-center font-sans text-sm">
              {range === 'day' ? "Finish today's puzzle to get on the board." : 'Play a puzzle to get on the board.'}
            </p>
          )}
          <p className="mt-4 font-sans text-xs">Points: 6 for a win in one guess down to 1 for six. A loss or a missed day scores 0.</p>
        </div>
      )}
    </Modal>
  );
}
