import { isRealName } from '../lib/names.js';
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
  if (isRealName(user.displayName, user.email)) return user.displayName.trim();
  return nameFromEmail(user.email) || 'Player';
}

/** Best guess at a name when Entra didn't give us one: "james.fraser@x" -> "James Fraser". */
export function nameFromEmail(email: string): string {
  return (email.split('@')[0] ?? '')
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/** A player, for reports and emails. */
export interface PlayerRecord {
  id: string;
  name: string;
  email: string;
  monthlyEmail: boolean;
  /** Kept off leaderboards, rival search and the monthly report. */
  hidden: boolean;
}

/** A finished game, for reports. */
export interface GameResult {
  userId: string;
  puzzleNumber: number;
  won: boolean;
  guessCount: number;
}

export interface UserSettings {
  monthlyEmail: boolean;
  teamsReminder: boolean;
}

/** The Teams bot's 1:1 chat with a person. */
export interface TeamsConversationRef {
  aadObjectId: string;
  email: string | null;
  conversationId: string;
  serviceUrl: string;
}

/** Someone to remind: opted in, recently active, hasn't started today's puzzle, has the app. */
export interface ReminderRecipient {
  userId: string;
  name: string;
  conversationId: string;
  serviceUrl: string;
  aadObjectId: string;
}

export type RivalryStatus = 'pending' | 'active' | 'declined' | 'cancelled' | 'ended';

export interface RivalryRecord {
  id: number;
  challengerId: string;
  opponentId: string;
  status: RivalryStatus;
  createdAt: Date;
  startPuzzle: number | null;
  endPuzzle: number | null;
}

/** Thrown by addGuess when another request already saved that guess position. */
export class GuessConflictError extends Error {}

/** Persistence used by the game service. PrismaStore in Azure, MemoryStore in tests. */
export interface GameStore {
  /** Saves the user. A null displayName keeps the one already stored. */
  touchUser(user: UserInfo): Promise<void>;
  /** The name to show for a user (display name, else a guess from their email). */
  userName(userId: string): Promise<string | null>;
  /** Users with no real display name stored, for filling in from the directory. */
  unnamedUsers(): Promise<{ id: string; email: string }[]>;
  setDisplayName(userId: string, displayName: string): Promise<void>;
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
  /**
   * Finished games for puzzles from..to (inclusive), grouped by user and result.
   * Hidden players are left out, except `alsoUserId` (so they still see their own recap).
   */
  leaderboardRows(from: number, to: number, alsoUserId?: string): Promise<LeaderboardRow[]>;

  // ---- Scheduled jobs (Teams reminder, monthly email) ----
  /** Finished games for puzzles from..to (inclusive). */
  gamesBetween(from: number, to: number): Promise<GameResult[]>;
  players(): Promise<PlayerRecord[]>;
  /** Stored answers for puzzles from..to that have been played. */
  puzzleAnswers(from: number, to: number): Promise<{ puzzleNumber: number; answer: string }[]>;
  /** Most common first guesses for puzzles from..to. */
  openingWords(from: number, to: number, limit: number): Promise<{ word: string; count: number }[]>;
  /** Everyone who has started a puzzle, and how many solved it. */
  puzzleActivity(puzzleNumber: number): Promise<{ players: number; solved: number }>;
  /** Records that a monthly email is being sent; false if it already was. */
  claimMonthlyEmail(month: string, userId: string): Promise<boolean>;
  /** Undoes a claim when sending failed, so a retry can send it. */
  releaseMonthlyEmail(month: string, userId: string): Promise<void>;
  getSettings(userId: string): Promise<UserSettings>;
  updateSettings(userId: string, settings: Partial<UserSettings>): Promise<UserSettings>;

  // ---- Rivals ----
  createRivalry(challengerId: string, opponentId: string): Promise<RivalryRecord>;
  getRivalry(id: number): Promise<RivalryRecord | null>;
  /** Pending and active rivalries the user is part of. */
  openRivalries(userId: string): Promise<RivalryRecord[]>;
  /** Moves a rivalry from one status to another; false if it was no longer in `from`. */
  setRivalryStatus(
    id: number,
    from: RivalryStatus,
    to: RivalryStatus,
    fields: { now: Date; startPuzzle?: number; endPuzzle?: number | null; endedBy?: string },
  ): Promise<boolean>;
  /** Finished games of the given players for puzzles from..to. */
  gamesForUsers(userIds: string[], from: number, to: number): Promise<GameResult[]>;
  // ---- Teams bot ----
  saveTeamsConversation(ref: TeamsConversationRef): Promise<void>;
  deleteTeamsConversation(aadObjectId: string): Promise<void>;
  /** The player behind a Teams account (by object ID, else email), or null if they've never played. */
  findUserForTeams(aadObjectId: string, email: string | null): Promise<string | null>;
  reminderRecipients(puzzleNumber: number, activeSince: Date): Promise<ReminderRecipient[]>;
  /** People with the Teams app who have never played (no matching user). */
  newcomerConversations(): Promise<TeamsConversationRef[]>;
}
