import { monthPuzzles, puzzleDate, rankLeaderboard, today } from '@qualco-wordle/engine';
import { GameError, type GameDeps } from '../game/service.js';
import type { JobConfig } from './config.js';
import { renderMonthlyEmail } from './emailTemplate.js';
import { buildMonthlyReport, type PlayerReport } from './monthlyReport.js';
import { sendEmail } from './sendgrid.js';
import { reminderMessage, type ReminderInput } from './teamsCard.js';

export type JobResult = { skipped: string } | Record<string, unknown>;

const previousMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

// ---------- Teams reminder (weekdays at lunchtime) ----------

export async function buildReminder(deps: GameDeps, cfg: JobConfig): Promise<ReminderInput | null> {
  const t = today(deps.now());
  if (t.puzzleNumber == null) return null;
  const n = t.puzzleNumber;
  const input: ReminderInput = { puzzleNumber: n, ...(await deps.store.puzzleActivity(n)), appUrl: cfg.appUrl };

  // Yesterday's puzzle is over for everyone, so its answer can be shown.
  if (n > 1) {
    const answer = await deps.store.getPuzzleAnswer(n - 1);
    if (answer) {
      const board = rankLeaderboard(await deps.store.leaderboardRows(n - 1, n - 1));
      input.yesterday = {
        puzzleNumber: n - 1,
        answer,
        ...(await deps.store.puzzleActivity(n - 1)),
        top: board.slice(0, 3).map((e) => ({ name: e.name, guesses: e.won ? e.averageGuesses : null, points: e.points })),
      };
    }
  }
  return input;
}

export async function runReminder(deps: GameDeps, cfg: JobConfig): Promise<JobResult> {
  if (!cfg.teamsWebhookUrl) throw new GameError(503, 'not_configured', 'TEAMS_WEBHOOK_URL is not set');
  const input = await buildReminder(deps, cfg);
  if (!input) return { skipped: 'No puzzle today' };
  const res = await cfg.fetch(cfg.teamsWebhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reminderMessage(input)),
  });
  if (!res.ok) throw new Error(`Teams webhook returned ${res.status}`);
  return { posted: true, puzzleNumber: input.puzzleNumber, players: input.players };
}

// ---------- Monthly email (first puzzle day of each month) ----------

/**
 * The month to report on. Scheduled runs (no month given) only send on the first
 * puzzle day of a month, for the month before. A month can also be named, but
 * only once it's over, so no live answers are ever included.
 */
function reportMonth(deps: GameDeps, requested: string | null): string | { skipped: string } {
  const t = today(deps.now());
  const thisMonth = t.date.slice(0, 7);
  if (requested) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(requested)) throw new GameError(400, 'invalid_month', 'month must be YYYY-MM');
    if (requested >= thisMonth) throw new GameError(400, 'month_not_over', 'Only months that have ended can be reported');
    return requested;
  }
  const first = monthPuzzles(thisMonth);
  if (!first || puzzleDate(first.from) !== t.date) return { skipped: 'Not the first puzzle day of the month' };
  return previousMonth(thisMonth);
}

async function monthlyReports(deps: GameDeps, month: string) {
  const range = monthPuzzles(month);
  if (!range) return null;
  const [games, players, answers, openingWords] = await Promise.all([
    deps.store.gamesBetween(range.from, range.to),
    deps.store.players(),
    deps.store.puzzleAnswers(range.from, range.to),
    deps.store.openingWords(range.from, range.to, 3),
  ]);
  return buildMonthlyReport({ month, range, games, players, answers, openingWords });
}

const CONCURRENCY = 8;

export async function runMonthlyReport(deps: GameDeps, cfg: JobConfig, requested: string | null): Promise<JobResult> {
  if (!cfg.sendgridApiKey || !cfg.mailFrom) throw new GameError(503, 'not_configured', 'SENDGRID_API_KEY and MAIL_FROM must be set');
  const month = reportMonth(deps, requested);
  if (typeof month !== 'string') return month;
  const report = await monthlyReports(deps, month);
  if (!report) return { skipped: `No puzzles in ${month}` };

  const recipients = report.players.filter((p) => p.monthlyEmail && p.played > 0 && p.email.includes('@'));
  let sent = 0;
  let alreadySent = 0;
  const failed: string[] = [];

  const sendOne = async (p: PlayerReport) => {
    // Claim first, so a retried or overlapping run never emails anyone twice.
    if (!(await deps.store.claimMonthlyEmail(month, p.id))) {
      alreadySent++;
      return;
    }
    try {
      await sendEmail(cfg, { email: p.email, name: p.name }, renderMonthlyEmail(report.company, p, cfg.appUrl));
      sent++;
    } catch (e) {
      await deps.store.releaseMonthlyEmail(month, p.id);
      failed.push(`${p.id}: ${(e as Error).message}`);
    }
  };
  for (let i = 0; i < recipients.length; i += CONCURRENCY) {
    await Promise.all(recipients.slice(i, i + CONCURRENCY).map(sendOne));
  }

  const result = { month, recipients: recipients.length, sent, alreadySent, failed: failed.length };
  if (failed.length) throw new Error(`Monthly email: ${failed.length} failed (${JSON.stringify(result)}): ${failed.slice(0, 3).join('; ')}`);
  return result;
}

/** The email one player would get (or the top player's), for checking the design. */
export async function previewMonthlyEmail(deps: GameDeps, cfg: JobConfig, month: string, userId: string | null) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new GameError(400, 'invalid_month', 'month must be YYYY-MM');
  if (month >= today(deps.now()).date.slice(0, 7)) throw new GameError(400, 'month_not_over', 'Only months that have ended can be previewed');
  const report = await monthlyReports(deps, month);
  const player = report && (userId ? report.players.find((p) => p.id === userId) : report.players[0]);
  if (!report || !player) throw new GameError(404, 'no_data', `No games in ${month}${userId ? ' for that player' : ''}`);
  return renderMonthlyEmail(report.company, player, cfg.appUrl);
}
