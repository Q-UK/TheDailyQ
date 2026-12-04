import { useEffect, useRef, useState } from 'react';
import { api, ApiError, type PlayerMatch, type Rivals } from '../lib/api';
import { SearchIcon } from './icons';
import { Modal } from './Modal';

const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmt = (iso: string) => shortDate.format(new Date(`${iso}T12:00:00Z`));

const RESULT_STYLE = {
  won: 'bg-q-green text-q-ink',
  drawn: 'bg-q-slate text-q-ink',
  lost: 'bg-q-orange text-q-ink',
} as const;
const RESULT_LETTER = { won: 'W', drawn: 'D', lost: 'L' } as const;

const small = 'rounded-md px-3 py-1.5 font-sans text-sm font-bold';
const primary = `${small} bg-q-blue text-white hover:bg-q-blue-dark disabled:opacity-50`;
const secondary = `${small} border border-q-slate text-q-ink hover:bg-q-mist dark:text-white dark:hover:bg-q-night`;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5 first:mt-0">
      <h3 className="mb-2 font-heading font-bold text-q-blue dark:text-white">{title}</h3>
      {children}
    </section>
  );
}

function RivalCard({ rival, onEnd }: { rival: Rivals['rivals'][number]; onEnd: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false);
  const r = rival.record;
  const days = r.won + r.drawn + r.lost;
  const leading = r.won > r.lost ? 'You lead' : r.won < r.lost ? `${rival.name.split(' ')[0]} leads` : days ? 'All square' : 'No days yet';
  return (
    <li className="rounded-lg bg-q-mist/70 p-4 dark:bg-q-night" data-testid="rival">
      <div className="flex items-baseline justify-between gap-2">
        <p className="min-w-0 truncate font-heading font-bold text-q-ink dark:text-white">You vs {rival.name}</p>
        <p className="shrink-0 font-sans text-xs text-q-slate">since {fmt(rival.since)}</p>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center" aria-label={`Won ${r.won}, drawn ${r.drawn}, lost ${r.lost}`}>
        {(['won', 'drawn', 'lost'] as const).map((k) => (
          <div key={k} className="rounded-md bg-white py-2 dark:bg-q-night-2">
            <p className="font-heading text-2xl font-bold text-q-blue dark:text-white" data-testid={`rival-${k}`}>{r[k]}</p>
            <p className="font-sans text-xs capitalize">{k}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 font-sans text-sm">
        <span>
          <strong className="text-q-ink dark:text-white">{leading}</strong> · points {r.myPoints}–{r.theirPoints}
        </span>
        <span className="flex gap-1" aria-label="Recent days, newest first">
          {r.recent.map((d) => (
            <span
              key={d.puzzleNumber}
              title={`#${d.puzzleNumber}: you ${d.mine}, them ${d.theirs}`}
              className={`flex h-6 w-6 items-center justify-center rounded font-heading text-xs font-bold ${RESULT_STYLE[d.result]}`}
            >
              {RESULT_LETTER[d.result]}
            </span>
          ))}
        </span>
      </div>
      {rival.todayPending && <p className="mt-2 font-sans text-xs text-q-slate">Today counts once you've both finished.</p>}
      <div className="mt-3 text-right">
        {confirm ? (
          <span className="inline-flex items-center gap-2 font-sans text-sm">
            End this rivalry?
            <button type="button" className={secondary} onClick={() => setConfirm(false)}>
              Keep
            </button>
            <button type="button" className={`${small} bg-q-red text-white`} onClick={() => void onEnd()}>
              End
            </button>
          </span>
        ) : (
          <button type="button" className="font-sans text-xs text-q-slate underline hover:text-q-ink dark:hover:text-white" onClick={() => setConfirm(true)}>
            End rivalry
          </button>
        )}
      </div>
    </li>
  );
}

function ChallengeSearch({ onChallenged }: { onChallenged: (name: string) => Promise<void> }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PlayerMatch[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setResults(null);
      return;
    }
    const n = ++seq.current;
    const t = setTimeout(() => {
      api.players(query).then(
        (r) => n === seq.current && setResults(r),
        () => n === seq.current && setResults([]),
      );
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const challenge = async (p: PlayerMatch) => {
    setBusy(p.handle);
    setError(null);
    try {
      await api.challenge(p.handle);
      setQ('');
      await onChallenged(p.name);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <label className="flex items-center gap-2 rounded-md border-2 border-q-mist px-3 py-2 focus-within:border-q-sky dark:border-q-absent-dark">
        <SearchIcon />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search colleagues by name"
          aria-label="Search colleagues"
          className="min-w-0 flex-1 bg-transparent font-sans text-q-ink outline-none placeholder:text-q-slate dark:text-white"
        />
      </label>
      {error && <p className="mt-2 font-sans text-sm text-q-red" role="alert">{error}</p>}
      {results && (
        <ul className="mt-2 space-y-1" aria-label="Search results">
          {results.length === 0 && <li className="py-2 font-sans text-sm">Nobody found. They need to have played once.</li>}
          {results.map((p) => (
            <li key={p.handle} className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-q-mist/60 dark:hover:bg-q-night">
              <span className="min-w-0 truncate font-sans text-q-ink dark:text-white">{p.name}</span>
              {p.status ? (
                <span className="font-sans text-xs text-q-slate">{p.status === 'active' ? 'Rivals' : p.status === 'invited' ? 'Invite sent' : 'Invited you'}</span>
              ) : (
                <button type="button" className={primary} disabled={busy !== null} onClick={() => void challenge(p)}>
                  Challenge
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function RivalsModal({ onClose, onChange }: { onClose: () => void; onChange: (r: Rivals) => void }) {
  const [data, setData] = useState<Rivals | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = async () => {
    try {
      const r = await api.rivals();
      setData(r);
      onChange(r);
    } catch {
      setError("Couldn't load your rivals.");
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const act = async (id: number, action: 'accept' | 'decline' | 'cancel' | 'end', message: string) => {
    setError(null);
    try {
      await api.rivalAction(id, action);
      setNote(message);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
    }
    await load();
  };

  return (
    <Modal title="Rivals" onClose={onClose}>
      <p className="mb-4 font-sans text-sm">
        Challenge a colleague to a head-to-head. Each puzzle day, whoever scores more wins the day. It runs until one of you ends it.
      </p>
      {note && <p className="mb-3 rounded-md bg-q-green/30 px-3 py-2 font-sans text-sm text-q-ink dark:text-white" role="status">{note}</p>}
      {error && <p className="mb-3 font-sans text-sm text-q-red" role="alert">{error}</p>}
      {!data && !error && <p className="font-sans">Loading…</p>}

      {data && (
        <>
          {data.incoming.length > 0 && (
            <Section title="Invites">
              <ul className="space-y-2">
                {data.incoming.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2 rounded-lg border-2 border-q-orange p-3" data-testid="invite">
                    <span className="min-w-0 font-sans text-q-ink dark:text-white">
                      <strong>{i.name}</strong> challenged you
                    </span>
                    <span className="flex shrink-0 gap-2">
                      <button type="button" className={secondary} onClick={() => void act(i.id, 'decline', `Declined ${i.name}'s challenge.`)}>
                        Decline
                      </button>
                      <button type="button" className={primary} onClick={() => void act(i.id, 'accept', `You and ${i.name} are now rivals. Good luck!`)}>
                        Accept
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title="Your rivals">
            {data.rivals.length === 0 ? (
              <p className="font-sans text-sm text-q-slate">No rivals yet. Challenge someone below.</p>
            ) : (
              <ul className="space-y-3">
                {data.rivals.map((r) => (
                  <RivalCard key={r.id} rival={r} onEnd={() => act(r.id, 'end', `Your rivalry with ${r.name} has ended.`)} />
                ))}
              </ul>
            )}
          </Section>

          {data.outgoing.length > 0 && (
            <Section title="Waiting for a reply">
              <ul className="space-y-1">
                {data.outgoing.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 font-sans text-sm" data-testid="outgoing">
                    <span className="min-w-0 truncate">
                      Waiting for <strong className="text-q-ink dark:text-white">{o.name}</strong>
                    </span>
                    <button type="button" className={secondary} onClick={() => void act(o.id, 'cancel', `Cancelled your challenge to ${o.name}.`)}>
                      Cancel
                    </button>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title="Challenge a colleague">
            <ChallengeSearch
              onChallenged={async (name) => {
                setNote(`Challenge sent to ${name}. It starts when they accept.`);
                await load();
              }}
            />
          </Section>
        </>
      )}
    </Modal>
  );
}
