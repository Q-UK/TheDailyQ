import { describe, expect, it, vi } from 'vitest';
import { ALLOWED_GUESSES } from '../words/allowed';
import { ANSWERS } from '../words/answers';
import type { Principal } from '../lib/principal';
import { MemoryStore } from '../game/memoryStore';
import { GameError, getToday, submitGuess, type GameDeps } from '../game/service';
import type { JobConfig } from './config';
import { escapeHtml, renderMonthlyEmail } from './emailTemplate';
import { buildMonthlyReport, firstName } from './monthlyReport';
import { previewMonthlyEmail, runMonthlyReport, runReminder } from './jobs';

const user = (id: string, name: string | null): Principal => ({ userId: id, userDetails: `${id}@qualco.co.uk`, name, roles: ['authenticated'] });
const ann = user('ann', 'Ann Lee');
const bob = user('bob', 'Bob <b>Smith</b>');
const cat = user('cat', null);

function setup(now: string) {
  const store = new MemoryStore();
  const clock = { now: new Date(now) };
  const deps: GameDeps = { store, seed: 'test-seed', answers: ANSWERS, allowedGuesses: new Set(ALLOWED_GUESSES), now: () => clock.now };
  const sent: { url: string; body: any }[] = [];
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return new Response(null, { status: 202 });
  });
  const cfg: JobConfig = {
    jobsKey: 'k'.repeat(40),
    teamsWebhookUrl: 'https://teams.example/webhook',
    sendgridApiKey: 'SG.test',
    mailFrom: 'thedailyq@qualco.co.uk',
    appUrl: 'https://dailyq.example',
    fetch: fetchMock as unknown as typeof fetch,
  };
  return { store, deps, clock, cfg, sent, fetchMock };
}

async function play(deps: GameDeps, u: Principal, words: string[]) {
  await getToday(deps, u);
  for (const w of words) await submitGuess(deps, u, { guess: w });
}

describe('Teams reminder', () => {
  it('posts today’s activity, and yesterday’s word and top players', async () => {
    const { deps, store, clock, cfg, sent } = setup('2026-12-14T09:00:00Z');
    store.overrides.set('2026-12-14', 'crane');
    store.overrides.set('2026-12-15', 'slate');
    await play(deps, ann, ['crane']);
    await play(deps, bob, ['slate', 'crane']);
    clock.now = new Date('2026-12-15T12:00:00Z');
    await play(deps, cat, ['crane']); // still playing today

    expect(await runReminder(deps, cfg)).toMatchObject({ posted: true, puzzleNumber: 2, players: 1 });
    expect(sent[0]!.url).toBe(cfg.teamsWebhookUrl);
    const text = JSON.stringify(sent[0]!.body);
    expect(text).toContain('The Daily Q #2 is live');
    expect(text).toContain('1 colleague has played so far');
    expect(text).toContain('CRANE'); // yesterday's word
    expect(text).toContain('Ann Lee (1/6)');
    expect(text).not.toContain('SLATE'); // today's word is never shown
    expect(sent[0]!.body.attachments[0].contentType).toBe('application/vnd.microsoft.card.adaptive');
  });

  it('skips days without a puzzle, and needs a webhook', async () => {
    const { deps, cfg, fetchMock } = setup('2026-12-19T12:00:00Z'); // Saturday
    expect(await runReminder(deps, cfg)).toEqual({ skipped: 'No puzzle today' });
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(runReminder(deps, { ...cfg, teamsWebhookUrl: undefined })).rejects.toBeInstanceOf(GameError);
  });
});

describe('monthly report', () => {
  async function december() {
    const s = setup('2026-12-14T09:00:00Z');
    s.store.overrides.set('2026-12-14', 'crane');
    s.store.overrides.set('2026-12-15', 'slate');
    await play(s.deps, ann, ['crane']); // 6
    await play(s.deps, bob, ['slate', 'crane']); // 5
    await play(s.deps, cat, ['slate', 'slate', 'slate', 'slate', 'slate', 'slate']); // lost
    s.clock.now = new Date('2026-12-15T09:00:00Z');
    await play(s.deps, ann, ['slate']); // 6
    return s;
  }

  it('builds company and player numbers', async () => {
    const { store } = await december();
    const report = buildMonthlyReport({
      month: '2026-12',
      range: { from: 1, to: 12 },
      games: await store.gamesBetween(1, 12),
      players: await store.players(),
      answers: await store.puzzleAnswers(1, 12),
      openingWords: await store.openingWords(1, 12, 3),
    });
    expect(report.company).toMatchObject({ monthLabel: 'December 2026', puzzleDays: 12, players: 3, games: 4, solveRate: 75 });
    expect(report.company.winners.map((w) => w.name)).toEqual(['Ann Lee']);
    expect(report.company.toughest).toMatchObject({ puzzleNumber: 1, answer: 'crane', solveRate: 67 });
    expect(report.company.openingWords[0]).toEqual({ word: 'slate', count: 3 });
    const annReport = report.players.find((p) => p.id === 'ann')!;
    expect(annReport).toMatchObject({ rank: 1, points: 12, played: 2, won: 2, bestPlayStreak: 2, bestWinStreak: 2, fastest: { puzzleNumber: 1, guesses: 1 } });
    expect(annReport.distribution).toEqual([2, 0, 0, 0, 0, 0]);
  });

  it('sends one email per player, once, only on the first puzzle day of the month', async () => {
    const { deps, clock, cfg, sent, store } = await december();
    await store.updateSettings('cat', { monthlyEmail: false });

    clock.now = new Date('2026-12-31T09:00:00Z');
    expect(await runMonthlyReport(deps, cfg, null)).toEqual({ skipped: 'Not the first puzzle day of the month' });

    clock.now = new Date('2027-01-04T09:00:00Z'); // 1 Jan is a bank holiday
    expect(await runMonthlyReport(deps, cfg, null)).toEqual({ month: '2026-12', recipients: 2, sent: 2, alreadySent: 0, failed: 0 });
    expect(sent.map((s) => s.body.personalizations[0].to[0].email).sort()).toEqual(['ann@qualco.co.uk', 'bob@qualco.co.uk']);
    expect(sent.find((s) => s.body.personalizations[0].to[0].email === 'ann@qualco.co.uk')!.body.subject).toBe('🏆 You won The Daily Q in December 2026!');

    // A retry sends nothing new.
    expect(await runMonthlyReport(deps, cfg, null)).toMatchObject({ sent: 0, alreadySent: 2 });
    expect(sent).toHaveLength(2);
  });

  it('releases the claim when sending fails, so a retry can send it', async () => {
    const { deps, clock, cfg } = await december();
    clock.now = new Date('2027-01-04T09:00:00Z');
    const failing = { ...cfg, fetch: (async () => new Response('nope', { status: 500 })) as unknown as typeof fetch };
    await expect(runMonthlyReport(deps, failing, null)).rejects.toThrow(/3 failed/);
    expect(await runMonthlyReport(deps, cfg, null)).toMatchObject({ sent: 3 });
  });

  it('only reports months that have ended', async () => {
    const { deps, cfg } = await december();
    await expect(runMonthlyReport(deps, cfg, '2026-12')).rejects.toMatchObject({ code: 'month_not_over' });
    await expect(previewMonthlyEmail(deps, cfg, '2026-12', null)).rejects.toMatchObject({ code: 'month_not_over' });
  });

  it('renders an escaped, branded email', async () => {
    const { deps, clock, cfg } = await december();
    clock.now = new Date('2027-01-04T09:00:00Z');
    const mail = await previewMonthlyEmail(deps, cfg, '2026-12', 'bob');
    expect(mail.subject).toBe('Your Daily Q roundup for December 2026: 2nd place');
    expect(mail.html).toContain('Bob &lt;b&gt;Smith&lt;/b&gt;');
    expect(mail.html).not.toContain('<b>Smith</b>');
    expect(mail.html).toContain('#2f5f9a');
    expect(mail.html).toContain('href="https://dailyq.example"');
    expect(mail.text).toContain('You finished 2nd of 3 with 5 points.');
  });
});

describe('helpers', () => {
  it('first names and escaping', () => {
    expect(firstName('James Fraser')).toBe('James');
    expect(firstName('james.fraser')).toBe('James');
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
  it('renders without wins or a toughest word', () => {
    const report = buildMonthlyReport({
      month: '2026-12',
      range: { from: 1, to: 12 },
      games: [{ userId: 'cat', puzzleNumber: 1, won: false, guessCount: 6 }],
      players: [{ id: 'cat', name: 'cat', email: 'cat@qualco.co.uk', monthlyEmail: true }],
      answers: [],
      openingWords: [],
    });
    const mail = renderMonthlyEmail(report.company, report.players[0]!, 'https://x');
    expect(report.company.winners).toEqual([]);
    expect(mail.html).toContain('Hi Cat');
  });
});
