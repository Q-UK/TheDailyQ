import { LAUNCH_DATE, score, today, type Colour } from '@qualco-wordle/engine';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { loginUrl } from '../auth';
import { longDate, relativeDay } from '../lib/dates';
import { FlameIcon, GridIcon, MicrosoftLogo, TrophyIcon } from './icons';
import { FLIP_MS, FLIP_STEP_MS, Tile } from './Tile';

// ---------- Demo board: a three-guess game that plays itself on a loop ----------

const DEMO_ANSWER = 'daily';
const DEMO_GUESSES = ['slate', 'mails', 'daily'];
const TYPE_STEP_MS = 110;
const ROW_MS = 5 * TYPE_STEP_MS + 250 + 4 * FLIP_STEP_MS + FLIP_MS + 350;
const HOLD_MS = 3200;

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Rows typed and revealed so far; loops unless the user prefers reduced motion. */
function useDemo() {
  const still = useMemo(reducedMotion, []);
  const [state, setState] = useState(still ? { typed: 3, revealed: 3, bounce: false, loop: 0 } : { typed: 0, revealed: 0, bounce: false, loop: 0 });

  useEffect(() => {
    if (still) return;
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    const start = 700;
    DEMO_GUESSES.forEach((_, i) => {
      at(start + i * ROW_MS, () => setState((s) => ({ ...s, typed: i + 1 })));
      at(start + i * ROW_MS + 5 * TYPE_STEP_MS + 250, () => setState((s) => ({ ...s, revealed: i + 1 })));
    });
    const end = start + (DEMO_GUESSES.length - 1) * ROW_MS + 5 * TYPE_STEP_MS + 250 + 4 * FLIP_STEP_MS + FLIP_MS;
    at(end, () => setState((s) => ({ ...s, bounce: true })));
    at(end + HOLD_MS, () => setState((s) => ({ typed: 0, revealed: 0, bounce: false, loop: s.loop + 1 })));
    return () => timers.forEach(clearTimeout);
  }, [still, state.loop]);

  return state;
}

function DemoBoard() {
  const { typed, revealed, bounce, loop } = useDemo();
  const colours = useMemo(() => DEMO_GUESSES.map((g) => score(g, DEMO_ANSWER)), []);

  return (
    <div className="flex flex-col gap-1.5" aria-hidden="true" key={loop}>
      {DEMO_GUESSES.map((word, r) => (
        <div key={r} className="flex gap-1.5">
          {[...word].map((letter, c) => {
            const isRevealed = r < revealed;
            const isTyped = r < typed;
            const last = r === DEMO_GUESSES.length - 1;
            const colour: Colour | undefined = isRevealed ? colours[r]![c] : undefined;
            return (
              <div key={c} className={isTyped && !isRevealed ? 'animate-pop' : ''} style={{ animationDelay: `${c * TYPE_STEP_MS}ms` } as CSSProperties}>
                <Tile
                  size="md"
                  highContrast={false}
                  letter={isTyped || isRevealed ? letter : undefined}
                  colour={colour}
                  animation={isRevealed ? (bounce && last ? 'bounce' : 'flip') : undefined}
                  delay={bounce && last ? c * 100 : c * FLIP_STEP_MS}
                />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ---------- Background: brand-coloured tiles drifting slowly ----------

const FLOATERS: { top: string; left: string; size: number; colour: string; letter?: string; tilt: number; duration: number; delay: number }[] = [
  { top: '6%', left: '6%', size: 56, colour: 'bg-q-green', letter: 'Q', tilt: -8, duration: 9, delay: 0 },
  { top: '14%', left: '80%', size: 44, colour: 'bg-q-orange', letter: 'W', tilt: 10, duration: 11, delay: -3 },
  { top: '72%', left: '8%', size: 48, colour: 'bg-q-sky', letter: 'O', tilt: 6, duration: 10, delay: -5 },
  { top: '82%', left: '78%', size: 60, colour: 'bg-q-blue', letter: 'R', tilt: -6, duration: 12, delay: -2 },
  { top: '42%', left: '90%', size: 32, colour: 'bg-q-slate', tilt: 12, duration: 8, delay: -4 },
  { top: '38%', left: '2%', size: 28, colour: 'bg-q-orange', tilt: -14, duration: 10, delay: -6 },
  { top: '4%', left: '46%', size: 26, colour: 'bg-q-slate', tilt: 8, duration: 9, delay: -1 },
  { top: '88%', left: '22%', size: 34, colour: 'bg-q-green', letter: 'D', tilt: -10, duration: 11, delay: -7 },
  { top: '58%', left: '84%', size: 22, colour: 'bg-q-magenta', tilt: 16, duration: 7, delay: -2 },
  { top: '24%', left: '16%', size: 20, colour: 'bg-q-sky', tilt: -12, duration: 8, delay: -3 },
];

function Floaters() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {FLOATERS.map((f, i) => (
        <div
          key={i}
          className={`absolute flex animate-float items-center justify-center rounded-lg font-heading font-extrabold text-white opacity-25 shadow-sm dark:opacity-20 ${f.colour}`}
          style={
            {
              top: f.top,
              left: f.left,
              width: f.size,
              height: f.size,
              fontSize: f.size * 0.5,
              '--tilt': `${f.tilt}deg`,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
            } as CSSProperties
          }
        >
          {f.letter}
        </div>
      ))}
    </div>
  );
}

// ---------- Page ----------

function Status() {
  const t = today(new Date());
  if (t.date < LAUNCH_DATE) {
    const days = Math.round((Date.parse(`${LAUNCH_DATE}T00:00:00Z`) - Date.parse(`${t.date}T00:00:00Z`)) / 86_400_000);
    return (
      <>
        <span className="h-2 w-2 rounded-full bg-q-orange" />
        Launches {longDate(LAUNCH_DATE)} · {days === 1 ? 'tomorrow' : `in ${days} days`}
      </>
    );
  }
  if (t.puzzleNumber != null) {
    return (
      <>
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping-slow rounded-full bg-q-green" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-q-green" />
        </span>
        Puzzle #{t.puzzleNumber} is live
      </>
    );
  }
  return (
    <>
      <span className="h-2 w-2 rounded-full bg-q-slate" />
      Next puzzle {relativeDay(t.nextPuzzleDate, t.date)}
    </>
  );
}

const FEATURES = [
  { icon: <GridIcon />, title: 'One word a day', text: 'Six guesses, every weekday' },
  { icon: <FlameIcon />, title: 'Keep the streak', text: 'Weekends and bank holidays are safe' },
  { icon: <TrophyIcon />, title: 'Top the table', text: 'Daily, weekly and monthly leaderboards' },
];

const rise = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

export function SignIn() {
  return (
    <main className="relative flex min-h-full flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-q-mist/70 to-white px-4 py-10 dark:from-q-night-2 dark:to-q-night">
      <Floaters />

      <div className="relative w-full max-w-md animate-rise rounded-2xl bg-white px-6 py-8 text-center shadow-xl ring-1 ring-q-mist sm:px-10 dark:bg-q-night-2 dark:ring-q-absent-dark">
        <div className="mx-auto mb-6 flex w-fit justify-center">
          <DemoBoard />
        </div>

        <h1 className="animate-rise font-heading text-4xl font-extrabold tracking-tight text-q-blue dark:text-white" style={rise(120)}>
          The Daily{' '}
          <span className="inline-flex h-11 w-11 -rotate-6 items-center justify-center rounded-lg bg-q-blue align-middle text-white shadow-md dark:bg-q-sky dark:text-q-ink">
            Q
          </span>
        </h1>
        <p className="mx-auto mt-3 max-w-xs animate-rise font-sans text-q-text dark:text-[#c9d1dd]" style={rise(220)}>
          Five letters. Six guesses. One new word every weekday for everyone at Qualco UK.
        </p>

        <p
          className="mx-auto mt-4 inline-flex animate-rise items-center gap-2 rounded-full bg-q-mist px-3 py-1 font-sans text-xs font-bold text-q-ink dark:bg-q-night dark:text-white"
          style={rise(300)}
          data-testid="launch-status"
        >
          <Status />
        </p>

        <a
          href={loginUrl}
          className="group mt-6 flex w-full animate-rise items-center justify-center gap-3 rounded-lg bg-q-blue px-5 py-3 font-sans font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:bg-q-blue-dark hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-q-sky active:translate-y-0"
          style={rise(380)}
        >
          <span className="flex h-7 w-7 items-center justify-center rounded bg-white">
            <MicrosoftLogo />
          </span>
          Sign in with Microsoft
        </a>
        <p className="mt-2 animate-rise font-sans text-xs text-q-slate" style={rise(440)}>
          Use your Qualco Microsoft account
        </p>

        <ul className="mt-7 grid gap-3 border-t border-q-mist pt-6 text-left sm:grid-cols-3 sm:gap-2 sm:text-center dark:border-q-absent-dark">
          {FEATURES.map((f, i) => (
            <li key={f.title} className="flex animate-rise items-center gap-3 sm:flex-col sm:gap-1.5" style={rise(520 + i * 90)}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-q-blue/10 text-q-blue dark:bg-q-sky/15 dark:text-q-sky [&_svg]:h-5 [&_svg]:w-5">
                {f.icon}
              </span>
              <span className="font-sans text-sm leading-tight">
                <strong className="block text-q-ink dark:text-white">{f.title}</strong>
                <span className="text-xs text-q-text dark:text-[#c9d1dd]">{f.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative mt-6 animate-rise font-sans text-xs text-q-slate" style={rise(800)}>
        For Qualco UK staff
      </p>
    </main>
  );
}
