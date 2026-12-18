import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALLOWED_GUESSES } from '../words/allowed';
import { ANSWERS } from '../words/answers';
import type { Principal } from '../lib/principal';
import { MemoryStore } from '../game/memoryStore';
import { GameError, getToday, submitGuess, updateSettings, type GameDeps } from '../game/service';
import type { JobConfig } from './config';
import { escapeHtml, renderMonthlyEmail } from './emailTemplate';
import { buildMonthlyReport, firstName } from './monthlyReport';
import { previewMonthlyEmail, runMonthlyReport, runReminder } from './jobs';
import { resetBotTokenCache } from '../bot/connector';

const SERVICE = 'https://smba.trafficmanager.net/uk/';
const chat = (store: MemoryStore, id: string) =>
  store.saveTeamsConversation({ aadObjectId: id, email: `${id}@qualco.co.uk`, conversationId: `a:${id}`, serviceUrl: SERVICE });

const user = (id: string, name: string | null): Principal => ({ userId: id, userDetails: `${id}@qualco.co.uk`, name, roles: ['authenticated'] });
const ann = user('ann', 'Ann Lee');
const bob = user('bob', 'Bob <b>Smith</b>');
const cat = user('cat', null);

function setup(now: string) {
  const store = new MemoryStore();
  const clock = { now: new Date(now) };
  const deps: GameDeps = { store, seed: 'test-seed', answers: ANSWERS, allowedGuesses: new Set(ALLOWED_GUESSES), now: () => clock.now };
  const sent: { url: string; body: any }[] = [];
  /** Status Teams returns for a conversation ID (default 201). */
  const teamsStatus = new Map<string, number>();
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith('https://login.microsoftonline.com/')) return Response.json({ access_token: 'bot-token', expires_in: 3600 });
    const conv = u.match(/conversations\/([^/]+)\/activities/)?.[1];
    if (conv) {
      const status = teamsStatus.get(decodeURIComponent(conv)) ?? 201;
      if (status < 300) sent.push({ url: u, body: JSON.parse(String(init?.body)) });
      return new Response(null, { status });
    }
    sent.push({ url: u, body: JSON.parse(String(init?.body)) });
    return new Response(null, { status: 202 });
  });
  const cfg: JobConfig = {
    jobsKey: 'k'.repeat(40),
    bot: { appId: 'bot-app', appSecret: 'bot-secret', tenantId: 'tenant-1' },
    sendgridApiKey: 'SG.test',
    mailFrom: 'thedailyq@qualco.co.uk',
    appUrl: 'https://dailyq.example',
    fetch: fetchMock as unknown as typeof fetch,
  };
  return { store, deps, clock, cfg, sent, fetchMock, teamsStatus };
}

async function play(deps: GameDeps, u: Principal, words: string[]) {
  await getToday(deps, u);
  for (const w of words) await submitGuess(deps, u, { guess: w });
}

describe('Teams reminder', () => {
  beforeEach(() => resetBotTokenCache());

  async function twoDays() {
    const s = setup('2026-12-14T09:00:00Z');
    s.store.overrides.set('2026-12-14', 'crane');
    s.store.overrides.set('2026-12-15', 'slate');
    await play(s.deps, ann, ['crane']);
    await play(s.deps, bob, ['slate', 'crane']);
    await play(s.deps, cat, ['crane']);
    s.clock.now = new Date('2026-12-15T12:00:00Z');
    return s;
  }

  it('messages each person who has not played today, with their streak and yesterday’s word', async () => {
    const { deps, store, cfg, sent } = await twoDays();
    for (const id of ['ann', 'bob', 'cat']) await chat(store, id);
    await play(deps, cat, ['crane']); // cat has started today

    expect(await runReminder(deps, cfg)).toEqual({ puzzleNumber: 2, recipients: 2, sent: 2, removed: 0, failed: 0 });
    expect(sent.map((m) => m.url).sort()).toEqual([`${SERVICE}v3/conversations/a%3Aann/activities`, `${SERVICE}v3/conversations/a%3Abob/activities`]);
    const toAnn = JSON.stringify(sent.find((m) => m.url.includes('ann'))!.body);
    expect(toAnn).toContain('Hi Ann, QWordle #2 is waiting');
    expect(toAnn).toContain('You played last time');
    expect(toAnn).toContain('1 colleague has played so far');
    expect(toAnn).toContain('CRANE'); // yesterday's word
    expect(toAnn).toContain('Reply **stop**');
    expect(toAnn).not.toContain('SLATE'); // today's word is never shown
  });

  it('skips people who opted out, are inactive or have no Teams chat', async () => {
    const { deps, store, cfg, sent, clock } = await twoDays();
    await chat(store, 'ann');
    await chat(store, 'bob');
    await store.updateSettings('bob', { teamsReminder: false });
    expect(await runReminder(deps, cfg)).toMatchObject({ recipients: 1, sent: 1 });
    expect(sent[0]!.url).toContain('ann');

    // MemoryStore stamps lastSeen with the real clock, so set it to the game clock here.
    for (const id of ['ann', 'bob']) store.lastSeen.set(id, new Date('2026-12-15T12:00:00Z'));
    clock.now = new Date('2027-01-25T12:00:00Z'); // over 30 days since anyone played
    sent.length = 0;
    expect(await runReminder(deps, cfg)).toMatchObject({ recipients: 0, sent: 0 });
  });

  it('matches by email when the Teams ID differs, and forgets chats Teams says are gone', async () => {
    const { deps, store, cfg, teamsStatus } = await twoDays();
    await store.saveTeamsConversation({ aadObjectId: 'other-id', email: 'ANN@qualco.co.uk', conversationId: 'a:x', serviceUrl: SERVICE });
    await chat(store, 'bob');
    teamsStatus.set('a:bob', 403);
    expect(await runReminder(deps, cfg)).toMatchObject({ recipients: 2, sent: 1, removed: 1, failed: 0 });
    expect(store.teams.has('bob')).toBe(false);
  });

  it('on launch day, introduces the game to everyone with the app who has not played', async () => {
    const { deps, store, cfg, sent } = setup('2026-12-14T12:00:00Z');
    store.overrides.set('2026-12-14', 'crane');
    for (const id of ['ann', 'bob', 'cat', 'newbie']) await chat(store, id);
    await getToday(deps, ann); // signed in, not finished: still told
    await getToday(deps, bob);
    await store.updateSettings('bob', { teamsReminder: false }); // opted out
    await play(deps, cat, ['crane']); // already played
    expect(await runReminder(deps, cfg)).toEqual({ puzzleNumber: 1, launch: true, recipients: 2, sent: 2, removed: 0, failed: 0 });
    const texts = sent.map((m) => JSON.stringify(m.body));
    expect(texts.some((t) => t.includes('Hi Ann, QWordle starts today'))).toBe(true);
    expect(texts.some((t) => t.includes('"QWordle starts today'))).toBe(true); // the newcomer, no name
    expect(texts.every((t) => t.includes('1 colleague has already played puzzle #1') && !t.includes('CRANE'))).toBe(true);
  });

  it('skips days without a puzzle, and needs the bot settings', async () => {
    const { deps, cfg, fetchMock } = setup('2026-12-19T12:00:00Z'); // Saturday
    expect(await runReminder(deps, cfg)).toEqual({ skipped: 'No puzzle today' });
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(runReminder(deps, { ...cfg, bot: undefined })).rejects.toBeInstanceOf(GameError);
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

    clock.now = new Date('2027-01-04T09:00:00Z'); // the Christmas break ends on 3 Jan
    expect(await runMonthlyReport(deps, cfg, null)).toEqual({ month: '2026-12', recipients: 2, sent: 2, alreadySent: 0, failed: 0 });
    expect(sent.map((s) => s.body.personalizations[0].to[0].email).sort()).toEqual(['ann@qualco.co.uk', 'bob@qualco.co.uk']);
    expect(sent.find((s) => s.body.personalizations[0].to[0].email === 'ann@qualco.co.uk')!.body.subject).toBe('🏆 You won QWordle in December 2026!');

    // A retry sends nothing new.
    expect(await runMonthlyReport(deps, cfg, null)).toMatchObject({ sent: 0, alreadySent: 2 });
    expect(sent).toHaveLength(2);
  });

  it('leaves hidden players out of the report and sends them nothing', async () => {
    const { deps, clock, cfg, sent, store } = await december();
    store.hidden.add('ann');
    clock.now = new Date('2027-01-04T09:00:00Z');
    expect(await runMonthlyReport(deps, cfg, null)).toMatchObject({ recipients: 2, sent: 2 });
    expect(sent.map((s) => s.body.personalizations[0].to[0].email).sort()).toEqual(['bob@qualco.co.uk', 'cat@qualco.co.uk']);
    expect(sent.find((s) => s.body.personalizations[0].to[0].email === 'bob@qualco.co.uk')!.body.subject).toBe('🏆 You won QWordle in December 2026!');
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
    expect(mail.subject).toBe('Your QWordle roundup for December 2026: 2nd place');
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
      players: [{ id: 'cat', name: 'cat', email: 'cat@qualco.co.uk', monthlyEmail: true, hidden: false }],
      answers: [],
      openingWords: [],
    });
    const mail = renderMonthlyEmail(report.company, report.players[0]!, 'https://x');
    expect(report.company.winners).toEqual([]);
    expect(mail.html).toContain('Hi Cat');
  });
});

describe('settings', () => {
  it('updates either setting and rejects bad values', async () => {
    const { deps } = setup('2026-12-14T09:00:00Z');
    expect(await updateSettings(deps, ann, { teamsReminder: false })).toEqual({ monthlyEmail: true, teamsReminder: false });
    expect(await updateSettings(deps, ann, { monthlyEmail: false })).toEqual({ monthlyEmail: false, teamsReminder: false });
    await expect(updateSettings(deps, ann, { teamsReminder: 'no' })).rejects.toBeInstanceOf(GameError);
    await expect(updateSettings(deps, ann, {})).rejects.toBeInstanceOf(GameError);
  });
});
