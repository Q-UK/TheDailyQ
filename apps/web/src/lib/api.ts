import type { Colour, Stats } from '@qualco-wordle/engine';

export type GameStatus = 'playing' | 'won' | 'lost';

export interface GameView {
  status: GameStatus;
  hardMode: boolean;
  guesses: { word: string; colours: Colour[] }[];
  answer?: string;
}

export interface Today {
  date: string;
  puzzleNumber: number | null;
  nextPuzzleDate: string;
  game: GameView | null;
  testClock?: string;
}

export interface GuessResult {
  colours: Colour[];
  status: GameStatus;
  guessCount: number;
  answer?: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } });
  const body = (await res.json().catch(() => null)) as (T & { error?: string; message?: string }) | null;
  if (!res.ok) {
    throw new ApiError(res.status, body?.error ?? 'error', body?.message ?? `Request failed (${res.status})`);
  }
  return body as T;
}

export const api = {
  today: () => call<Today>('/api/today'),
  stats: () => call<Stats>('/api/stats'),
  guess: (guess: string, hardMode: boolean) =>
    call<GuessResult>('/api/guess', { method: 'POST', body: JSON.stringify({ guess, hardMode }) }),
};
