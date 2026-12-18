import { isRealName } from '../lib/names.js';
import type { FinishedGame, LeaderboardRow } from '@qualco-wordle/engine';
import type { PrismaClient } from '../generated/prisma/client.js';
import { decodeColours, encodeColours } from './colours.js';
import { GuessConflictError, playerName, type GameResult, type PlayerRecord, type RivalryRecord, type RivalryStatus, type UserSettings, type GameStatus, type GameStore, type StoredGame, type StoredGuess, type UserInfo, type ReminderRecipient, type TeamsConversationRef } from './store.js';

const isUniqueViolation = (e: unknown) => (e as { code?: string } | null)?.code === 'P2002';
const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

export class PrismaStore implements GameStore {
  constructor(private readonly db: PrismaClient) {}

  async touchUser(user: UserInfo) {
    await this.db.user.upsert({
      where: { id: user.id },
      create: { id: user.id, email: user.email, displayName: user.displayName },
      update: { email: user.email, displayName: user.displayName ?? undefined, lastSeenAt: new Date() },
    });
  }

  async userName(userId: string) {
    const u = await this.db.user.findUnique({ where: { id: userId }, select: { email: true, displayName: true } });
    return u ? playerName(u) : null;
  }

  async unnamedUsers() {
    const users = await this.db.user.findMany({ select: { id: true, email: true, displayName: true } });
    return users.filter((u) => !isRealName(u.displayName, u.email)).map((u) => ({ id: u.id, email: u.email }));
  }

  async setDisplayName(userId: string, displayName: string) {
    await this.db.user.updateMany({ where: { id: userId }, data: { displayName } });
  }

  async getPuzzleAnswer(puzzleNumber: number) {
    return (await this.db.puzzle.findUnique({ where: { number: puzzleNumber } }))?.answer ?? null;
  }

  async savePuzzleAnswer(puzzleNumber: number, date: string, answer: string) {
    try {
      await this.db.puzzle.create({ data: { number: puzzleNumber, date: asDate(date), answer } });
      return answer;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      return (await this.getPuzzleAnswer(puzzleNumber))!;
    }
  }

  async getOverride(date: string) {
    return (await this.db.answerOverride.findUnique({ where: { date: asDate(date) } }))?.answer ?? null;
  }

  async getGame(userId: string, puzzleNumber: number): Promise<StoredGame | null> {
    const g = await this.db.game.findUnique({
      where: { userId_puzzleNumber: { userId, puzzleNumber } },
      include: { guesses: { orderBy: { position: 'asc' } } },
    });
    if (!g) return null;
    return {
      id: g.id,
      userId: g.userId,
      puzzleNumber: g.puzzleNumber,
      hardMode: g.hardMode,
      status: g.status as GameStatus,
      guesses: g.guesses.map((x) => ({ word: x.word, colours: decodeColours(x.colours) })),
      startedAt: g.startedAt,
      finishedAt: g.finishedAt,
    };
  }

  async createGame(userId: string, puzzleNumber: number, hardMode: boolean) {
    try {
      await this.db.game.create({ data: { userId, puzzleNumber, hardMode } });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
    return (await this.getGame(userId, puzzleNumber))!;
  }

  async addGuess(gameId: number, position: number, guess: StoredGuess, status: GameStatus, now: Date) {
    try {
      await this.db.$transaction(async (tx) => {
        await tx.guess.create({
          data: { gameId, position, word: guess.word, colours: encodeColours(guess.colours) },
        });
        const updated = await tx.game.updateMany({
          where: { id: gameId, guessCount: position - 1, status: 'playing' },
          data: { guessCount: position, status, finishedAt: status === 'playing' ? null : now },
        });
        if (updated.count !== 1) throw new GuessConflictError();
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new GuessConflictError();
      throw e;
    }
  }

  async finishedGames(userId: string): Promise<FinishedGame[]> {
    const games = await this.db.game.findMany({
      where: { userId, status: { in: ['won', 'lost'] } },
      select: { puzzleNumber: true, status: true, guessCount: true },
    });
    return games.map((g) => ({ puzzleNumber: g.puzzleNumber, won: g.status === 'won', guessCount: g.guessCount }));
  }

  async leaderboardRows(from: number, to: number, alsoUserId?: string): Promise<LeaderboardRow[]> {
    // At most 7 groups per player (won in 1..6, lost), so this stays small even for all-time.
    const [groups, users] = await Promise.all([
      this.db.game.groupBy({
        by: ['userId', 'status', 'guessCount'],
        where: {
          puzzleNumber: { gte: from, lte: to },
          status: { in: ['won', 'lost'] },
          OR: [{ user: { hidden: false } }, ...(alsoUserId ? [{ userId: alsoUserId }] : [])],
        },
        _count: { _all: true },
      }),
      this.db.user.findMany({ select: { id: true, email: true, displayName: true } }),
    ]);
    const names = new Map(users.map((u) => [u.id, playerName(u)]));
    return groups.map((g) => ({
      userId: g.userId,
      name: names.get(g.userId) ?? 'Player',
      won: g.status === 'won',
      guessCount: g.guessCount,
      games: g._count._all,
    }));
  }

  async gamesBetween(from: number, to: number): Promise<GameResult[]> {
    const games = await this.db.game.findMany({
      where: { puzzleNumber: { gte: from, lte: to }, status: { in: ['won', 'lost'] } },
      select: { userId: true, puzzleNumber: true, status: true, guessCount: true },
    });
    return games.map((g) => ({ userId: g.userId, puzzleNumber: g.puzzleNumber, won: g.status === 'won', guessCount: g.guessCount }));
  }

  async players(): Promise<PlayerRecord[]> {
    const users = await this.db.user.findMany({ select: { id: true, email: true, displayName: true, monthlyEmail: true, hidden: true } });
    return users.map((u) => ({ id: u.id, name: playerName(u), email: u.email, monthlyEmail: u.monthlyEmail, hidden: u.hidden }));
  }

  async puzzleAnswers(from: number, to: number) {
    const rows = await this.db.puzzle.findMany({ where: { number: { gte: from, lte: to } }, select: { number: true, answer: true } });
    return rows.map((r) => ({ puzzleNumber: r.number, answer: r.answer }));
  }

  async openingWords(from: number, to: number, limit: number) {
    const rows = await this.db.guess.groupBy({
      by: ['word'],
      where: { position: 1, game: { puzzleNumber: { gte: from, lte: to } } },
      _count: { _all: true },
      orderBy: [{ _count: { word: 'desc' } }, { word: 'asc' }],
      take: limit,
    });
    return rows.map((r) => ({ word: r.word, count: r._count._all }));
  }

  async puzzleActivity(puzzleNumber: number) {
    const [players, solved] = await Promise.all([
      this.db.game.count({ where: { puzzleNumber } }),
      this.db.game.count({ where: { puzzleNumber, status: 'won' } }),
    ]);
    return { players, solved };
  }

  async claimMonthlyEmail(month: string, userId: string) {
    try {
      await this.db.monthlyEmail.create({ data: { month, userId } });
      return true;
    } catch (e) {
      if (isUniqueViolation(e)) return false;
      throw e;
    }
  }

  async releaseMonthlyEmail(month: string, userId: string) {
    await this.db.monthlyEmail.deleteMany({ where: { month, userId } });
  }

  async getSettings(userId: string): Promise<UserSettings> {
    const u = await this.db.user.findUnique({ where: { id: userId }, select: { monthlyEmail: true, teamsReminder: true } });
    return { monthlyEmail: u?.monthlyEmail ?? true, teamsReminder: u?.teamsReminder ?? true };
  }

  async updateSettings(userId: string, settings: Partial<UserSettings>) {
    const u = await this.db.user.update({ where: { id: userId }, data: settings, select: { monthlyEmail: true, teamsReminder: true } });
    return { monthlyEmail: u.monthlyEmail, teamsReminder: u.teamsReminder };
  }

  async saveTeamsConversation(ref: TeamsConversationRef) {
    const data = { email: ref.email, conversationId: ref.conversationId, serviceUrl: ref.serviceUrl };
    await this.db.teamsConversation.upsert({ where: { aadObjectId: ref.aadObjectId }, create: { aadObjectId: ref.aadObjectId, ...data }, update: data });
  }

  async deleteTeamsConversation(aadObjectId: string) {
    await this.db.teamsConversation.deleteMany({ where: { aadObjectId } });
  }

  async findUserForTeams(aadObjectId: string, email: string | null) {
    const u = await this.db.user.findFirst({
      where: { OR: [{ id: aadObjectId }, ...(email ? [{ email }] : [])] },
      orderBy: { lastSeenAt: 'desc' },
      select: { id: true },
    });
    return u?.id ?? null;
  }

  async newcomerConversations(): Promise<TeamsConversationRef[]> {
    const [refs, users] = await Promise.all([this.db.teamsConversation.findMany(), this.db.user.findMany({ select: { id: true, email: true } })]);
    const ids = new Set(users.map((u) => u.id));
    const emails = new Set(users.map((u) => u.email.toLowerCase()));
    return refs
      .filter((r) => !ids.has(r.aadObjectId) && !(r.email && emails.has(r.email.toLowerCase())))
      .map((r) => ({ aadObjectId: r.aadObjectId, email: r.email, conversationId: r.conversationId, serviceUrl: r.serviceUrl }));
  }

  async reminderRecipients(puzzleNumber: number, activeSince: Date): Promise<ReminderRecipient[]> {
    const [refs, users] = await Promise.all([
      this.db.teamsConversation.findMany(),
      this.db.user.findMany({
        where: { teamsReminder: true, lastSeenAt: { gte: activeSince }, games: { none: { puzzleNumber } } },
        select: { id: true, email: true, displayName: true },
      }),
    ]);
    // Match by object ID; fall back to email (SQL Server's default collation is case-insensitive, so compare lower-case here).
    const byId = new Map(users.map((u) => [u.id, u]));
    const byEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));
    const out: ReminderRecipient[] = [];
    const seen = new Set<string>();
    for (const ref of refs) {
      const u = byId.get(ref.aadObjectId) ?? (ref.email ? byEmail.get(ref.email.toLowerCase()) : undefined);
      if (!u || seen.has(u.id)) continue;
      seen.add(u.id);
      out.push({ userId: u.id, name: playerName(u), conversationId: ref.conversationId, serviceUrl: ref.serviceUrl, aadObjectId: ref.aadObjectId });
    }
    return out;
  }

  private static rivalry(r: { id: number; challengerId: string; opponentId: string; status: string; createdAt: Date; startPuzzle: number | null; endPuzzle: number | null }): RivalryRecord {
    return { id: r.id, challengerId: r.challengerId, opponentId: r.opponentId, status: r.status as RivalryStatus, createdAt: r.createdAt, startPuzzle: r.startPuzzle, endPuzzle: r.endPuzzle };
  }

  async createRivalry(challengerId: string, opponentId: string) {
    return PrismaStore.rivalry(await this.db.rivalry.create({ data: { challengerId, opponentId } }));
  }

  async getRivalry(id: number) {
    const r = await this.db.rivalry.findUnique({ where: { id } });
    return r && PrismaStore.rivalry(r);
  }

  async openRivalries(userId: string) {
    const rows = await this.db.rivalry.findMany({
      where: { OR: [{ challengerId: userId }, { opponentId: userId }], status: { in: ['pending', 'active'] } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(PrismaStore.rivalry);
  }

  async setRivalryStatus(
    id: number,
    from: RivalryStatus,
    to: RivalryStatus,
    fields: { now: Date; startPuzzle?: number; endPuzzle?: number | null; endedBy?: string },
  ) {
    const ending = to === 'ended' || to === 'cancelled';
    const updated = await this.db.rivalry.updateMany({
      where: { id, status: from },
      data: {
        status: to,
        ...(from === 'pending' && { respondedAt: fields.now }),
        ...(fields.startPuzzle !== undefined && { startPuzzle: fields.startPuzzle }),
        ...(ending && { endedAt: fields.now, endPuzzle: fields.endPuzzle ?? null, endedBy: fields.endedBy ?? null }),
      },
    });
    return updated.count === 1;
  }

  async gamesForUsers(userIds: string[], from: number, to: number): Promise<GameResult[]> {
    const games = await this.db.game.findMany({
      where: { userId: { in: userIds }, puzzleNumber: { gte: from, lte: to }, status: { in: ['won', 'lost'] } },
      select: { userId: true, puzzleNumber: true, status: true, guessCount: true },
    });
    return games.map((g) => ({ userId: g.userId, puzzleNumber: g.puzzleNumber, won: g.status === 'won', guessCount: g.guessCount }));
  }
}
