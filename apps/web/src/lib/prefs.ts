import { useCallback, useEffect, useState } from 'react';

export type Theme = 'system' | 'light' | 'dark';

export interface Prefs {
  theme: Theme;
  highContrast: boolean;
  /** Default for new games; a game's hard mode is fixed by its first guess. */
  hardMode: boolean;
  /** Key clicks, tile reveals and win/lose sounds. Off by default (most people play at work). */
  sounds: boolean;
}

const KEY = 'dailyq.prefs';
const DEFAULTS: Prefs = { theme: 'system', highContrast: false, hardMode: false, sounds: false };

function load(): Prefs {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
  } catch {
    return DEFAULTS;
  }
}

function systemDark() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

/** Preferences kept in this browser only (they are conveniences, not game state). */
export function usePrefs() {
  const [prefs, setPrefs] = useState<Prefs>(load);
  const [osDark, setOsDark] = useState(systemDark);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onChange = () => setOsDark(mq.matches);
    mq?.addEventListener('change', onChange);
    return () => mq?.removeEventListener('change', onChange);
  }, []);

  const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && osDark);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }, [dark]);

  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* private mode: keep in memory */
      }
      return next;
    });
  }, []);

  return { prefs, update, dark };
}
