import type { FinishedGame, LeaderboardRow } from '@qualco-wordle/engine';
import type { PrismaClient } from '../generated/prisma/client.js';
import { decodeColours, encodeColours } from './colours.js';
import { GuessConflictError, playerName, type GameStatus, type GameStore, type StoredGame, type StoredGuess, type UserInfo } from './store.js';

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

  async leaderboardRows(from: number, to: number): Promise<LeaderboardRow[]> {
    // At most 7 groups per player (won in 1..6, lost), so this stays small even for all-time.
    const [groups, users] = await Promise.all([
      this.db.game.groupBy({
        by: ['userId', 'status', 'guessCount'],
        where: { puzzleNumber: { gte: from, lte: to }, status: { in: ['won', 'lost'] } },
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
}
