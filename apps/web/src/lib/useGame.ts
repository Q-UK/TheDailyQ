import { WORD_LENGTH } from '@qualco-wordle/engine';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FLIP_MS, FLIP_STEP_MS } from '../components/Tile';
import { api, ApiError, type GameView, type Today } from './api';
import { confetti } from './confetti';
import { letterStates } from './letters';
import { sounds } from './sounds';

const REVEAL_MS = (WORD_LENGTH - 1) * FLIP_STEP_MS + FLIP_MS;
const PRAISE = ['Genius', 'Magnificent', 'Impressive', 'Splendid', 'Great', 'Phew'];

interface Options {
  hardModePref: boolean;
  toast: (text: string, ms?: number) => void;
  onFinished: () => void;
}

export function useGame({ hardModePref, toast, onFinished }: Options) {
  const [today, setToday] = useState<Today | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [revealRow, setRevealRow] = useState<number | null>(null);
  const [bounceRow, setBounceRow] = useState<number | null>(null);
  const [shake, setShake] = useState(false);
  const timers = useRef<number[]>([]);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const load = useCallback(() => {
    setLoadError(null);
    api.today().then(setToday, (e: Error) => setLoadError(e.message));
  }, []);
  useEffect(load, [load]);

  const game: GameView | null = today?.game ?? null;
  const guesses = game?.guesses ?? [];
  const playing = today?.puzzleNumber != null && (!game || game.status === 'playing');
  const hardMode = game ? game.hardMode : hardModePref;
  const locked = !playing || busy || revealRow !== null;

  // Keyboard colours update once the flipping row has finished revealing.
  const keyStates = useMemo(
    () => letterStates(revealRow === null ? guesses : guesses.slice(0, revealRow)),
    [guesses, revealRow],
  );

  const doShake = () => {
    setShake(true);
    later(() => setShake(false), 500);
  };

  const submit = useCallback(async () => {
    if (input.length < WORD_LENGTH) {
      toast('Not enough letters');
      sounds.invalid();
      doShake();
      return;
    }
    setBusy(true);
    try {
      const r = await api.guess(input, hardMode);
      const row = guesses.length;
      setToday((t) =>
        t && {
          ...t,
          game: {
            status: r.status,
            hardMode,
            guesses: [...(t.game?.guesses ?? []), { word: input, colours: r.colours }],
            ...(r.answer && { answer: r.answer }),
          },
        },
      );
      setInput('');
      setRevealRow(row);
      sounds.reveal(r.colours, FLIP_STEP_MS, FLIP_MS);
      later(() => {
        setRevealRow(null);
        if (r.status === 'won') {
          toast(PRAISE[row] ?? 'Well done', 2000);
          sounds.win(row + 1);
          setBounceRow(row);
          later(() => setBounceRow(null), 1000);
          // A one- or two-guess solve deserves a celebration.
          if (row <= 1) later(() => void confetti({ big: row === 0 }), 450);
          later(onFinished, 1800);
        } else if (r.status === 'lost') {
          toast(r.answer!.toUpperCase(), 4000);
          sounds.lose();
          later(onFinished, 2500);
        }
      }, REVEAL_MS);
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, 'network', 'Network error, try again');
      toast(err.message, err.code === 'hard_mode' ? 2500 : 1600);
      if (err.status === 400 || err.status === 422) {
        sounds.invalid();
        doShake();
      }
      if (err.code === 'game_over' || err.code === 'conflict') load();
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, hardMode, guesses.length, toast, onFinished, load]);

  const press = useCallback(
    (key: string) => {
      if (locked) return;
      if (key === 'Enter') void submit();
      else if (key === 'Backspace') {
        if (input.length) sounds.backspace();
        setInput((s) => s.slice(0, -1));
      } else if (/^[a-z]$/i.test(key)) {
        if (input.length < WORD_LENGTH) sounds.key();
        setInput((s) => (s.length < WORD_LENGTH ? s + key.toLowerCase() : s));
      }
    },
    [locked, submit, input.length],
  );

  return { today, loadError, reload: load, game, guesses, input, playing, hardMode, locked, keyStates, revealRow, bounceRow, shake, press };
}
