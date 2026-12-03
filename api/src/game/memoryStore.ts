import type { FinishedGame, LeaderboardRow } from '@qualco-wordle/engine';
import { GuessConflictError, playerName, type GameStatus, type GameStore, type StoredGame, type StoredGuess, type UserInfo } from './store.js';

/** In-memory GameStore for tests. Mirrors the database's unique constraints. */
export class MemoryStore implements GameStore {
  users = new Map<string, UserInfo>();
  puzzles = new Map<number, { date: string; answer: string }>();
  overrides = new Map<string, string>();
  games: StoredGame[] = [];

  async touchUser(user: UserInfo) {
    this.users.set(user.id, user);
  }
  async getPuzzleAnswer(n: number) {
    return this.puzzles.get(n)?.answer ?? null;
  }
  async savePuzzleAnswer(n: number, date: string, answer: string) {
    if (!this.puzzles.has(n)) this.puzzles.set(n, { date, answer });
    return this.puzzles.get(n)!.answer;
  }
  async getOverride(date: string) {
    return this.overrides.get(date) ?? null;
  }
  async getGame(userId: string, puzzleNumber: number) {
    const g = this.games.find((x) => x.userId === userId && x.puzzleNumber === puzzleNumber);
    return g ? structuredClone(g) : null;
  }
  async createGame(userId: string, puzzleNumber: number, hardMode: boolean) {
    // Mirrors the database's foreign keys (Game -> Puzzle, Game -> User).
    if (!this.puzzles.has(puzzleNumber)) throw new Error(`Foreign key: puzzle ${puzzleNumber} is not saved`);
    if (!this.users.has(userId)) throw new Error(`Foreign key: user ${userId} is not saved`);
    if (!this.games.some((x) => x.userId === userId && x.puzzleNumber === puzzleNumber)) {
      this.games.push({
        id: this.games.length + 1, userId, puzzleNumber, hardMode,
        status: 'playing', guesses: [], startedAt: new Date(), finishedAt: null,
      });
    }
    return (await this.getGame(userId, puzzleNumber))!;
  }
  async addGuess(gameId: number, position: number, guess: StoredGuess, status: GameStatus, now: Date) {
    const g = this.games.find((x) => x.id === gameId)!;
    if (g.guesses.length !== position - 1 || g.status !== 'playing') throw new GuessConflictError();
    g.guesses.push(guess);
    g.status = status;
    if (status !== 'playing') g.finishedAt = now;
  }
  async finishedGames(userId: string): Promise<FinishedGame[]> {
    return this.games
      .filter((g) => g.userId === userId && g.status !== 'playing')
      .map((g) => ({ puzzleNumber: g.puzzleNumber, won: g.status === 'won', guessCount: g.guesses.length }));
  }
  async leaderboardRows(from: number, to: number): Promise<LeaderboardRow[]> {
    const groups = new Map<string, LeaderboardRow>();
    for (const g of this.games) {
      if (g.status === 'playing' || g.puzzleNumber < from || g.puzzleNumber > to) continue;
      const key = `${g.userId}|${g.status}|${g.guesses.length}`;
      const row = groups.get(key) ?? {
        userId: g.userId,
        name: playerName(this.users.get(g.userId) ?? { email: g.userId, displayName: null }),
        won: g.status === 'won',
        guessCount: g.guesses.length,
        games: 0,
      };
      row.games++;
      groups.set(key, row);
    }
    return [...groups.values()];
  }
}
