import type { Colour, FinishedGame, LeaderboardRow } from '@qualco-wordle/engine';

export type GameStatus = 'playing' | 'won' | 'lost';

export interface StoredGuess {
  word: string;
  colours: Colour[];
}

export interface StoredGame {
  id: number;
  userId: string;
  puzzleNumber: number;
  hardMode: boolean;
  status: GameStatus;
  guesses: StoredGuess[];
  startedAt: Date;
  finishedAt: Date | null;
}

export interface UserInfo {
  id: string;
  email: string;
  displayName: string | null;
}

/** The name shown on leaderboards: display name, else the start of the email. */
export function playerName(user: { email: string; displayName: string | null }): string {
  return user.displayName?.trim() || user.email.split('@')[0] || 'Player';
}

/** Thrown by addGuess when another request already saved that guess position. */
export class GuessConflictError extends Error {}

/** Persistence used by the game service. PrismaStore in Azure, MemoryStore in tests. */
export interface GameStore {
  touchUser(user: UserInfo): Promise<void>;
  /** The stored answer for a puzzle, or null if it hasn't been played yet. */
  getPuzzleAnswer(puzzleNumber: number): Promise<string | null>;
  /** Stores the answer; if another request got there first, returns theirs. */
  savePuzzleAnswer(puzzleNumber: number, date: string, answer: string): Promise<string>;
  getOverride(date: string): Promise<string | null>;
  getGame(userId: string, puzzleNumber: number): Promise<StoredGame | null>;
  /** Creates the game, or returns the existing one (unique on user + puzzle). */
  createGame(userId: string, puzzleNumber: number, hardMode: boolean): Promise<StoredGame>;
  /**
   * Saves guess number `position` (1-based) and the new status atomically.
   * Must throw GuessConflictError if that position is already taken.
   */
  addGuess(gameId: number, position: number, guess: StoredGuess, status: GameStatus, now: Date): Promise<void>;
  finishedGames(userId: string): Promise<FinishedGame[]>;
  /** Finished games for puzzles from..to (inclusive), grouped by user and result. */
  leaderboardRows(from: number, to: number): Promise<LeaderboardRow[]>;
}
