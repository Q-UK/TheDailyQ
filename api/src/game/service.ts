import {
  MAX_GUESSES,
  WORD_LENGTH,
  LEADERBOARD_RANGES,
  hardModeViolation,
  isWin,
  leaderboardPuzzles,
  puzzleDate,
  score,
  rankLeaderboard,
  stats,
  today,
  type Colour,
  type LeaderboardRange,
  type Stats,
} from '@qualco-wordle/engine';
import { answerFor } from '../lib/answer.js';
import type { Principal } from '../lib/principal.js';
import { GuessConflictError, type GameStatus, type GameStore, type StoredGame, type UserSettings } from './store.js';

export class GameError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface GameDeps {
  store: GameStore;
  seed: string;
  answers: readonly string[];
  allowedGuesses: ReadonlySet<string>;
  now: () => Date;
  /** Shown as a banner when a test clock is active (never in production). */
  clockNote?: string;
}

export interface GameView {
  status: GameStatus;
  hardMode: boolean;
  guesses: { word: string; colours: Colour[] }[];
  /** Only present once the game is won or lost. */
  answer?: string;
}

export interface TodayView {
  date: string;
  puzzleNumber: number | null;
  nextPuzzleDate: string;
  game: GameView | null;
  testClock?: string;
}

const userInfo = (p: Principal) => ({ id: p.userId, email: p.userDetails, displayName: p.name });

async function answerForPuzzle(deps: GameDeps, puzzleNumber: number): Promise<string> {
  const stored = await deps.store.getPuzzleAnswer(puzzleNumber);
  if (stored) return stored;
  const date = puzzleDate(puzzleNumber);
  const answer = (await deps.store.getOverride(date)) ?? answerFor(puzzleNumber, deps.seed, deps.answers);
  return deps.store.savePuzzleAnswer(puzzleNumber, date, answer);
}

async function view(deps: GameDeps, game: StoredGame | null): Promise<GameView | null> {
  if (!game) return null;
  const v: GameView = {
    status: game.status,
    hardMode: game.hardMode,
    guesses: game.guesses.map((g) => ({ word: g.word, colours: g.colours })),
  };
  // Security rule: the answer is only ever sent once the game is over.
  if (game.status !== 'playing') v.answer = await answerForPuzzle(deps, game.puzzleNumber);
  return v;
}

export async function getToday(deps: GameDeps, user: Principal): Promise<TodayView> {
  await deps.store.touchUser(userInfo(user));
  const t = today(deps.now());
  const game = t.puzzleNumber === null ? null : await deps.store.getGame(user.userId, t.puzzleNumber);
  return {
    date: t.date,
    puzzleNumber: t.puzzleNumber,
    nextPuzzleDate: t.nextPuzzleDate,
    game: await view(deps, game),
    ...(deps.clockNote && { testClock: deps.clockNote }),
  };
}

export interface GuessResult {
  colours: Colour[];
  status: GameStatus;
  guessCount: number;
  answer?: string;
}

export async function submitGuess(
  deps: GameDeps,
  user: Principal,
  input: { guess: unknown; hardMode?: unknown },
): Promise<GuessResult> {
  const word = typeof input.guess === 'string' ? input.guess.trim().toLowerCase() : '';
  if (!new RegExp(`^[a-z]{${WORD_LENGTH}}$`).test(word)) {
    throw new GameError(400, 'invalid_guess', `Guesses must be ${WORD_LENGTH} letters`);
  }

  const t = today(deps.now());
  if (t.puzzleNumber === null) {
    throw new GameError(409, 'no_puzzle_today', `There's no puzzle today. The next one is on ${t.nextPuzzleDate}`);
  }
  if (!deps.allowedGuesses.has(word)) {
    throw new GameError(422, 'not_a_word', 'Not in word list');
  }

  await deps.store.touchUser(userInfo(user));
  // Fixes the answer (and saves the Puzzle row) before the game is created: Game has a
  // foreign key to Puzzle. The answer is only sent to the client once the game is over.
  const answer = await answerForPuzzle(deps, t.puzzleNumber);
  const game =
    (await deps.store.getGame(user.userId, t.puzzleNumber)) ??
    (await deps.store.createGame(user.userId, t.puzzleNumber, input.hardMode === true));

  if (game.status !== 'playing') {
    throw new GameError(409, 'game_over', "You've already finished today's puzzle");
  }
  if (game.hardMode) {
    const problem = hardModeViolation(game.guesses.map((g) => ({ guess: g.word, colours: g.colours })), word);
    if (problem) throw new GameError(422, 'hard_mode', problem);
  }

  const colours = score(word, answer);
  const position = game.guesses.length + 1;
  const status: GameStatus = isWin(colours) ? 'won' : position >= MAX_GUESSES ? 'lost' : 'playing';

  try {
    await deps.store.addGuess(game.id, position, { word, colours }, status, deps.now());
  } catch (e) {
    if (e instanceof GuessConflictError) {
      throw new GameError(409, 'conflict', 'Another guess was saved at the same time. Refresh and try again');
    }
    throw e;
  }

  return { colours, status, guessCount: position, ...(status !== 'playing' && { answer }) };
}

export async function getStats(deps: GameDeps, user: Principal): Promise<Stats> {
  const t = today(deps.now());
  const games = await deps.store.finishedGames(user.userId);
  return stats(games, t.latestPuzzleNumber, t.puzzleNumber !== null);
}

export async function getSettings(deps: GameDeps, user: Principal) {
  await deps.store.touchUser(userInfo(user));
  return deps.store.getSettings(user.userId);
}

const SETTING_KEYS = ['monthlyEmail', 'teamsReminder'] as const;

export async function updateSettings(deps: GameDeps, user: Principal, body: Record<string, unknown>) {
  const changes: Partial<UserSettings> = {};
  for (const key of SETTING_KEYS) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== 'boolean') throw new GameError(400, 'invalid_settings', `${key} must be true or false`);
    changes[key] = body[key];
  }
  if (!Object.keys(changes).length) throw new GameError(400, 'invalid_settings', `Send at least one of ${SETTING_KEYS.join(', ')}`);
  await deps.store.touchUser(userInfo(user));
  return deps.store.updateSettings(user.userId, changes);
}

export interface LeaderboardEntryView {
  rank: number;
  name: string;
  points: number;
  played: number;
  won: number;
  averageGuesses: number | null;
  /** True for the signed-in user. */
  me: boolean;
}

export interface LeaderboardView {
  range: LeaderboardRange;
  scope: 'company';
  /** Dates of the first and last puzzles covered, or null if none yet. */
  from: string | null;
  to: string | null;
  players: number;
  /** The top LEADERBOARD_SIZE players. */
  entries: LeaderboardEntryView[];
  /** The signed-in user's entry, even if outside the top; null if they haven't played. */
  me: LeaderboardEntryView | null;
}

export const LEADERBOARD_SIZE = 50;

export async function getLeaderboard(
  deps: GameDeps,
  user: Principal,
  query: { range: string | null; scope: string | null },
): Promise<LeaderboardView> {
  const range = (query.range ?? 'day') as LeaderboardRange;
  if (!LEADERBOARD_RANGES.includes(range)) {
    throw new GameError(400, 'invalid_range', `range must be one of ${LEADERBOARD_RANGES.join(', ')}`);
  }
  const scope = query.scope ?? 'company';
  if (scope === 'department') {
    throw new GameError(400, 'not_available', 'Department leagues are coming in January');
  }
  if (scope !== 'company') throw new GameError(400, 'invalid_scope', 'scope must be company');

  const puzzles = leaderboardPuzzles(range, deps.now());
  const ranked = puzzles ? rankLeaderboard(await deps.store.leaderboardRows(puzzles.from, puzzles.to)) : [];
  // Other players' IDs are not sent to the client.
  const toView = ({ userId, ...e }: (typeof ranked)[number]): LeaderboardEntryView => ({ ...e, me: userId === user.userId });
  const mine = ranked.find((e) => e.userId === user.userId);
  return {
    range,
    scope: 'company',
    from: puzzles && puzzleDate(puzzles.from),
    to: puzzles && puzzleDate(puzzles.to),
    players: ranked.length,
    entries: ranked.slice(0, LEADERBOARD_SIZE).map(toView),
    me: mine ? toView(mine) : null,
  };
}
