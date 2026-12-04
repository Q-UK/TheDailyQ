import type { Colour, DayRecap, LeaderboardRange, Stats } from '@qualco-wordle/engine';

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

export interface LeaderboardEntry {
  rank: number;
  name: string;
  points: number;
  played: number;
  won: number;
  averageGuesses: number | null;
  me: boolean;
}

export interface Leaderboard {
  range: LeaderboardRange;
  from: string | null;
  to: string | null;
  players: number;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
}

export interface UserSettings {
  monthlyEmail: boolean;
  teamsReminder: boolean;
}

export interface HeadToHead {
  won: number;
  drawn: number;
  lost: number;
  myPoints: number;
  theirPoints: number;
  recent: { puzzleNumber: number; result: 'won' | 'drawn' | 'lost'; mine: number; theirs: number }[];
}

export interface Rivals {
  rivals: { id: number; name: string; since: string; record: HeadToHead; todayPending: boolean }[];
  incoming: { id: number; name: string; createdAt: string }[];
  outgoing: { id: number; name: string; createdAt: string }[];
}

export interface PlayerMatch {
  name: string;
  handle: string;
  status: 'active' | 'invited' | 'invited_you' | null;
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
  me: () => call<{ userId: string; name: string }>('/api/me'),
  stats: () => call<Stats>('/api/stats'),
  recap: () => call<DayRecap>('/api/recap'),
  settings: () => call<UserSettings>('/api/settings'),
  rivals: () => call<Rivals>('/api/rivals'),
  players: (q: string) => call<PlayerMatch[]>(`/api/players?q=${encodeURIComponent(q)}`),
  challenge: (handle: string) => call<{ id: number }>('/api/rivals', { method: 'POST', body: JSON.stringify({ handle }) }),
  rivalAction: (id: number, action: 'accept' | 'decline' | 'cancel' | 'end') =>
    call<{ status: string }>(`/api/rivals/${id}/${action}`, { method: 'POST' }),
  updateSettings: (s: Partial<UserSettings>) => call<UserSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(s) }),
  leaderboard: (range: LeaderboardRange) => call<Leaderboard>(`/api/leaderboard?range=${range}&scope=company`),
  guess: (guess: string, hardMode: boolean) =>
    call<GuessResult>('/api/guess', { method: 'POST', body: JSON.stringify({ guess, hardMode }) }),
};
