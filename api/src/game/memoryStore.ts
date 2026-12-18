import { isRealName } from '../lib/names.js';
import type { FinishedGame, LeaderboardRow } from '@qualco-wordle/engine';
import { GuessConflictError, playerName, type GameResult, type PlayerRecord, type RivalryRecord, type RivalryStatus, type UserSettings, type GameStatus, type GameStore, type StoredGame, type StoredGuess, type UserInfo, type ReminderRecipient, type TeamsConversationRef } from './store.js';

/** In-memory GameStore for tests. Mirrors the database's unique constraints. */
export class MemoryStore implements GameStore {
  users = new Map<string, UserInfo>();
  puzzles = new Map<number, { date: string; answer: string }>();
  overrides = new Map<string, string>();
  games: StoredGame[] = [];
  settings = new Map<string, UserSettings>();
  monthlyEmails = new Set<string>();
  rivalries: RivalryRecord[] = [];
  teams = new Map<string, TeamsConversationRef>();
  lastSeen = new Map<string, Date>();
  hidden = new Set<string>();

  async touchUser(user: UserInfo) {
    const before = this.users.get(user.id);
    this.users.set(user.id, { ...user, displayName: user.displayName ?? before?.displayName ?? null });
    this.lastSeen.set(user.id, new Date());
  }
  async userName(userId: string) {
    const u = this.users.get(userId);
    return u ? playerName(u) : null;
  }
  async unnamedUsers() {
    return [...this.users.values()].filter((u) => !isRealName(u.displayName, u.email)).map((u) => ({ id: u.id, email: u.email }));
  }
  async setDisplayName(userId: string, displayName: string) {
    const u = this.users.get(userId);
    if (u) u.displayName = displayName;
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
  async leaderboardRows(from: number, to: number, alsoUserId?: string): Promise<LeaderboardRow[]> {
    const groups = new Map<string, LeaderboardRow>();
    for (const g of this.games) {
      if (g.status === 'playing' || g.puzzleNumber < from || g.puzzleNumber > to) continue;
      if (this.hidden.has(g.userId) && g.userId !== alsoUserId) continue;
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

  async gamesBetween(from: number, to: number): Promise<GameResult[]> {
    return this.games
      .filter((g) => g.status !== 'playing' && g.puzzleNumber >= from && g.puzzleNumber <= to)
      .map((g) => ({ userId: g.userId, puzzleNumber: g.puzzleNumber, won: g.status === 'won', guessCount: g.guesses.length }));
  }
  async players(): Promise<PlayerRecord[]> {
    return [...this.users.values()].map((u) => ({
      id: u.id,
      name: playerName(u),
      email: u.email,
      monthlyEmail: this.settings.get(u.id)?.monthlyEmail ?? true,
      hidden: this.hidden.has(u.id),
    }));
  }
  async puzzleAnswers(from: number, to: number) {
    return [...this.puzzles]
      .filter(([n]) => n >= from && n <= to)
      .map(([puzzleNumber, p]) => ({ puzzleNumber, answer: p.answer }));
  }
  async openingWords(from: number, to: number, limit: number) {
    const counts = new Map<string, number>();
    for (const g of this.games) {
      const first = g.guesses[0];
      if (first && g.puzzleNumber >= from && g.puzzleNumber <= to) counts.set(first.word, (counts.get(first.word) ?? 0) + 1);
    }
    return [...counts]
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
      .slice(0, limit);
  }
  async puzzleActivity(puzzleNumber: number) {
    const games = this.games.filter((g) => g.puzzleNumber === puzzleNumber);
    return { players: games.length, solved: games.filter((g) => g.status === 'won').length };
  }
  async claimMonthlyEmail(month: string, userId: string) {
    const key = `${month}|${userId}`;
    if (this.monthlyEmails.has(key)) return false;
    this.monthlyEmails.add(key);
    return true;
  }
  async releaseMonthlyEmail(month: string, userId: string) {
    this.monthlyEmails.delete(`${month}|${userId}`);
  }
  async getSettings(userId: string): Promise<UserSettings> {
    return { monthlyEmail: true, teamsReminder: true, ...this.settings.get(userId) };
  }
  async updateSettings(userId: string, settings: Partial<UserSettings>) {
    const next = { ...(await this.getSettings(userId)), ...settings };
    this.settings.set(userId, next);
    return next;
  }

  async createRivalry(challengerId: string, opponentId: string): Promise<RivalryRecord> {
    for (const id of [challengerId, opponentId]) if (!this.users.has(id)) throw new Error(`Foreign key: user ${id} is not saved`);
    const r: RivalryRecord = { id: this.rivalries.length + 1, challengerId, opponentId, status: 'pending', createdAt: new Date(), startPuzzle: null, endPuzzle: null };
    this.rivalries.push(r);
    return { ...r };
  }
  async getRivalry(id: number) {
    const r = this.rivalries.find((x) => x.id === id);
    return r ? { ...r } : null;
  }
  async openRivalries(userId: string) {
    return this.rivalries
      .filter((r) => (r.challengerId === userId || r.opponentId === userId) && (r.status === 'pending' || r.status === 'active'))
      .map((r) => ({ ...r }));
  }
  async setRivalryStatus(id: number, from: RivalryStatus, to: RivalryStatus, fields: { startPuzzle?: number; endPuzzle?: number | null }) {
    const r = this.rivalries.find((x) => x.id === id);
    if (!r || r.status !== from) return false;
    r.status = to;
    if (fields.startPuzzle !== undefined) r.startPuzzle = fields.startPuzzle;
    if (fields.endPuzzle !== undefined) r.endPuzzle = fields.endPuzzle;
    return true;
  }
  async gamesForUsers(userIds: string[], from: number, to: number) {
    return (await this.gamesBetween(from, to)).filter((g) => userIds.includes(g.userId));
  }
  async saveTeamsConversation(ref: TeamsConversationRef) {
    this.teams.set(ref.aadObjectId, { ...ref });
  }
  async deleteTeamsConversation(aadObjectId: string) {
    this.teams.delete(aadObjectId);
  }
  async findUserForTeams(aadObjectId: string, email: string | null) {
    if (this.users.has(aadObjectId)) return aadObjectId;
    const e = email?.toLowerCase();
    return [...this.users.values()].find((u) => e && u.email.toLowerCase() === e)?.id ?? null;
  }
  async newcomerConversations() {
    const out: TeamsConversationRef[] = [];
    for (const ref of this.teams.values()) if (!(await this.findUserForTeams(ref.aadObjectId, ref.email))) out.push({ ...ref });
    return out;
  }
  async reminderRecipients(puzzleNumber: number, activeSince: Date): Promise<ReminderRecipient[]> {
    const out: ReminderRecipient[] = [];
    for (const ref of this.teams.values()) {
      const userId = await this.findUserForTeams(ref.aadObjectId, ref.email);
      if (!userId) continue;
      const user = this.users.get(userId)!;
      if (!(await this.getSettings(userId)).teamsReminder) continue;
      if ((this.lastSeen.get(userId) ?? new Date(0)) < activeSince) continue;
      if (this.games.some((g) => g.userId === userId && g.puzzleNumber === puzzleNumber)) continue;
      out.push({ userId, name: playerName(user), conversationId: ref.conversationId, serviceUrl: ref.serviceUrl, aadObjectId: ref.aadObjectId });
    }
    return out;
  }
}
