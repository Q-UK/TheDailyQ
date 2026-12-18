import { monthPuzzles, puzzleDate, rankLeaderboard, streaks, today } from '@qualco-wordle/engine';
import { sendToConversation, TeamsSendError } from '../bot/connector.js';
import type { ReminderRecipient } from '../game/store.js';
import { GameError, type GameDeps } from '../game/service.js';
import type { JobConfig } from './config.js';
import { renderMonthlyEmail } from './emailTemplate.js';
import { buildMonthlyReport, firstName, type PlayerReport } from './monthlyReport.js';
import { sendEmail } from './sendgrid.js';
import { launchMessage, reminderMessage, type ReminderInput } from './teamsCard.js';

const CONCURRENCY = 8;

export type JobResult = { skipped: string } | Record<string, unknown>;

const previousMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

// ---------- Teams reminder (weekdays at lunchtime, one message per person) ----------

/** Only people who've played in the last 30 days are reminded. */
const ACTIVE_DAYS = 30;

type SharedReminder = Omit<ReminderInput, 'firstName' | 'playStreak'>;

export async function buildReminder(deps: GameDeps, cfg: JobConfig): Promise<SharedReminder | null> {
  const t = today(deps.now());
  if (t.puzzleNumber == null) return null;
  const n = t.puzzleNumber;
  const input: SharedReminder = { puzzleNumber: n, ...(await deps.store.puzzleActivity(n)), appUrl: cfg.appUrl };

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

/**
 * Messages each person who has the Teams app, hasn't turned reminders off, has
 * played recently and hasn't started today's puzzle. Never shows today's word.
 */
export async function runReminder(deps: GameDeps, cfg: JobConfig): Promise<JobResult> {
  const bot = cfg.bot;
  if (!bot) throw new GameError(503, 'not_configured', 'BOT_APP_ID, BOT_APP_SECRET and BOT_TENANT_ID must be set');
  const shared = await buildReminder(deps, cfg);
  if (!shared) return { skipped: 'No puzzle today' };
  const t = today(deps.now());
  const launchDay = shared.puzzleNumber === 1;
  // On launch day nobody has a history yet, so everyone with the app is told (except anyone who already played or opted out).
  const activeSince = launchDay ? new Date(0) : new Date(deps.now().getTime() - ACTIVE_DAYS * 86_400_000);
  const recipients: ReminderRecipient[] = await deps.store.reminderRecipients(shared.puzzleNumber, activeSince);
  if (launchDay) {
    for (const c of await deps.store.newcomerConversations()) {
      recipients.push({ userId: '', name: '', conversationId: c.conversationId, serviceUrl: c.serviceUrl, aadObjectId: c.aadObjectId });
    }
  }

  let sent = 0;
  let removed = 0;
  const failed: string[] = [];
  const sendOne = async (r: ReminderRecipient) => {
    try {
      const message = launchDay
        ? launchMessage({ appUrl: cfg.appUrl, firstName: r.name ? firstName(r.name) : null, players: shared.players })
        : reminderMessage({
            ...shared,
            firstName: firstName(r.name),
            playStreak: streaks(await deps.store.finishedGames(r.userId), t.latestPuzzleNumber, true).currentPlay,
          });
      await sendToConversation(bot, cfg.fetch, r.serviceUrl, r.conversationId, message);
      sent++;
    } catch (e) {
      if (e instanceof TeamsSendError && e.gone) {
        await deps.store.deleteTeamsConversation(r.aadObjectId);
        removed++;
      } else failed.push(`${r.userId || r.aadObjectId}: ${(e as Error).message}`);
    }
  };
  for (let i = 0; i < recipients.length; i += CONCURRENCY) {
    await Promise.all(recipients.slice(i, i + CONCURRENCY).map(sendOne));
  }

  const result = { puzzleNumber: shared.puzzleNumber, ...(launchDay && { launch: true }), recipients: recipients.length, sent, removed, failed: failed.length };
  if (failed.length) throw new Error(`Teams reminder: ${failed.length} failed (${JSON.stringify(result)}): ${failed.slice(0, 3).join('; ')}`);
  return result;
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
  // Hidden players are left out of the report (and so get no email).
  const hidden = new Set(players.filter((p) => p.hidden).map((p) => p.id));
  return buildMonthlyReport({ month, range, games: games.filter((g) => !hidden.has(g.userId)), players, answers, openingWords });
}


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
