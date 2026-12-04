import { MAX_GUESSES, points, rankLeaderboard, type LeaderboardEntry, type PuzzleRange } from '@qualco-wordle/engine';
import type { GameResult, PlayerRecord } from '../game/store.js';

export interface CompanyReport {
  month: string;
  /** "December 2026" */
  monthLabel: string;
  puzzleDays: number;
  players: number;
  games: number;
  solveRate: number;
  winners: LeaderboardEntry[];
  top: LeaderboardEntry[];
  /** Hardest puzzle by solve rate (needs at least 3 players and at least one loss). */
  toughest: { puzzleNumber: number; answer: string; solveRate: number; players: number } | null;
  openingWords: { word: string; count: number }[];
}

export interface PlayerReport {
  id: string;
  name: string;
  firstName: string;
  email: string;
  monthlyEmail: boolean;
  played: number;
  won: number;
  points: number;
  rank: number;
  winPercent: number;
  averageGuesses: number | null;
  /** distribution[i] = wins in i + 1 guesses */
  distribution: number[];
  bestPlayStreak: number;
  bestWinStreak: number;
  fastest: { puzzleNumber: number; guesses: number } | null;
}

export interface ReportInput {
  month: string;
  range: PuzzleRange;
  games: GameResult[];
  players: PlayerRecord[];
  answers: { puzzleNumber: number; answer: string }[];
  openingWords: { word: string; count: number }[];
}

const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

/** "James Fraser" or "james.fraser" -> "James" */
export function firstName(name: string): string {
  const first = name.split(/[\s._-]+/)[0] ?? name;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function longestRun(numbers: number[]): number {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  sorted.forEach((n, i) => {
    run = i > 0 && n === sorted[i - 1]! + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

/** Works out the company roundup and every player's own numbers for one month. */
export function buildMonthlyReport(input: ReportInput): { company: CompanyReport; players: PlayerReport[] } {
  const { games, range } = input;
  const byId = new Map(input.players.map((p) => [p.id, p]));
  const nameOf = (id: string) => byId.get(id)?.name ?? 'Player';

  // Leaderboard: one row per game is fine for rankLeaderboard.
  const board = rankLeaderboard(games.map((g) => ({ userId: g.userId, name: nameOf(g.userId), won: g.won, guessCount: g.guessCount, games: 1 })));
  const rankOf = new Map(board.map((e) => [e.userId, e.rank]));

  const perPuzzle = new Map<number, { players: number; solved: number }>();
  for (const g of games) {
    const p = perPuzzle.get(g.puzzleNumber) ?? { players: 0, solved: 0 };
    p.players++;
    if (g.won) p.solved++;
    perPuzzle.set(g.puzzleNumber, p);
  }
  const answerOf = new Map(input.answers.map((a) => [a.puzzleNumber, a.answer]));
  const toughest =
    [...perPuzzle]
      .filter(([n, p]) => p.players >= 3 && p.solved < p.players && answerOf.has(n))
      .map(([n, p]) => ({ puzzleNumber: n, answer: answerOf.get(n)!, solveRate: pct(p.solved, p.players), players: p.players }))
      .sort((a, b) => a.solveRate - b.solveRate || b.players - a.players)[0] ?? null;

  const solved = games.filter((g) => g.won).length;
  const [y, m] = input.month.split('-').map(Number) as [number, number];
  const company: CompanyReport = {
    month: input.month,
    monthLabel: monthFormat.format(new Date(Date.UTC(y, m - 1, 15))),
    puzzleDays: range.to - range.from + 1,
    players: board.length,
    games: games.length,
    solveRate: pct(solved, games.length),
    winners: board.filter((e) => e.rank === 1 && e.points > 0),
    top: board.slice(0, 5),
    toughest,
    openingWords: input.openingWords,
  };

  const players: PlayerReport[] = board.map((e) => {
    const p = byId.get(e.userId);
    const mine = games.filter((g) => g.userId === e.userId);
    const wins = mine.filter((g) => g.won);
    const distribution = Array.from({ length: MAX_GUESSES }, (_, i) => wins.filter((g) => g.guessCount === i + 1).length);
    const best = [...wins].sort((a, b) => a.guessCount - b.guessCount || a.puzzleNumber - b.puzzleNumber)[0];
    return {
      id: e.userId,
      name: e.name,
      firstName: firstName(e.name),
      email: p?.email ?? '',
      monthlyEmail: p?.monthlyEmail ?? false,
      played: mine.length,
      won: wins.length,
      points: mine.reduce((sum, g) => sum + points(g), 0),
      rank: rankOf.get(e.userId)!,
      winPercent: pct(wins.length, mine.length),
      averageGuesses: e.averageGuesses,
      distribution,
      bestPlayStreak: longestRun(mine.map((g) => g.puzzleNumber)),
      bestWinStreak: longestRun(wins.map((g) => g.puzzleNumber)),
      fastest: best ? { puzzleNumber: best.puzzleNumber, guesses: best.guessCount } : null,
    };
  });

  return { company, players };
}
