import { MAX_GUESSES } from '@qualco-wordle/engine';
import type { CompanyReport, PlayerReport } from './monthlyReport.js';

// Email HTML: tables and inline styles so it renders in Outlook (desktop and web) and on phones.
// Brand: Qualco blue E #2f5f9a, sky D #41aee0, green F #89cca1, orange G #f68f38, mist A #ebeaed.

const BLUE = '#2f5f9a';
const SKY = '#41aee0';
const GREEN = '#89cca1';
const ORANGE = '#f68f38';
const MIST = '#ebeaed';
const INK = '#10233a';
const TEXT = '#666666';
const SLATE = '#92a1bc';
const FONT = 'Arial, Helvetica, sans-serif';

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
const e = escapeHtml;

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function statTile(value: string, label: string, colour = BLUE) {
  return `<td width="25%" align="center" style="padding:6px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${MIST};border-radius:10px;">
      <tr><td align="center" style="padding:14px 4px 4px;font-family:${FONT};font-size:26px;line-height:30px;font-weight:bold;color:${colour};">${value}</td></tr>
      <tr><td align="center" style="padding:0 4px 12px;font-family:${FONT};font-size:12px;line-height:16px;color:${TEXT};">${label}</td></tr>
    </table>
  </td>`;
}

function heading(text: string) {
  return `<tr><td style="padding:26px 32px 10px;font-family:${FONT};font-size:18px;line-height:24px;font-weight:bold;color:${BLUE};">${text}</td></tr>`;
}

function factRow(label: string, value: string) {
  return `<tr>
    <td style="padding:7px 0;border-bottom:1px solid ${MIST};font-family:${FONT};font-size:14px;color:${TEXT};">${label}</td>
    <td align="right" style="padding:7px 0;border-bottom:1px solid ${MIST};font-family:${FONT};font-size:14px;font-weight:bold;color:${INK};">${value}</td>
  </tr>`;
}

function distribution(p: PlayerReport) {
  const max = Math.max(1, ...p.distribution);
  return p.distribution
    .map((n, i) => {
      const width = Math.max(8, Math.round((n / max) * 100));
      const best = p.fastest && p.fastest.guesses === i + 1;
      return `<tr>
        <td width="18" style="padding:3px 8px 3px 0;font-family:${FONT};font-size:13px;font-weight:bold;color:${INK};">${i + 1}</td>
        <td style="padding:3px 0;">
          <table role="presentation" width="${width}%" cellpadding="0" cellspacing="0"><tr>
            <td align="right" style="background:${n ? GREEN : MIST};border-radius:4px;padding:4px 8px;font-family:${FONT};font-size:12px;font-weight:bold;color:${INK};">${n}${best ? ' ⚡' : ''}</td>
          </tr></table>
        </td>
      </tr>`;
    })
    .join('');
}

function leaderboard(c: CompanyReport, me: PlayerReport) {
  const rows = c.top
    .map((r) => {
      const mine = r.userId === me.id;
      const bg = mine ? '#e3f3fb' : '#ffffff';
      return `<tr>
        <td width="36" style="background:${bg};padding:9px 6px 9px 12px;border-bottom:1px solid ${MIST};font-family:${FONT};font-size:14px;font-weight:bold;color:${SLATE};">${r.rank}</td>
        <td style="background:${bg};padding:9px 6px;border-bottom:1px solid ${MIST};font-family:${FONT};font-size:14px;color:${INK};${mine ? 'font-weight:bold;' : ''}">${e(r.name)}${mine ? ' (you)' : ''}</td>
        <td align="right" style="background:${bg};padding:9px 6px;border-bottom:1px solid ${MIST};font-family:${FONT};font-size:12px;color:${TEXT};">${r.won}/${r.played} won</td>
        <td align="right" width="50" style="background:${bg};padding:9px 12px 9px 6px;border-bottom:1px solid ${MIST};font-family:${FONT};font-size:16px;font-weight:bold;color:${BLUE};">${r.points}</td>
      </tr>`;
    })
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${MIST};border-radius:8px;border-collapse:separate;">${rows}</table>`;
}

function headline(c: CompanyReport, p: PlayerReport) {
  if (p.rank === 1) {
    return c.winners.length > 1
      ? `🏆 You were joint winner of ${e(c.monthLabel)}, with ${plural(p.points, 'point')}!`
      : `🏆 You won ${e(c.monthLabel)} with ${plural(p.points, 'point')}!`;
  }
  return `You played ${p.played} of ${c.puzzleDays} puzzles and finished <strong>${ordinal(p.rank)}</strong> of ${c.players} with ${plural(p.points, 'point')}.`;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function renderMonthlyEmail(c: CompanyReport, p: PlayerReport, appUrl: string): RenderedEmail {
  const subject = p.rank === 1 ? `🏆 You won QWordle in ${c.monthLabel}!` : `Your QWordle roundup for ${c.monthLabel}: ${ordinal(p.rank)} place`;
  const winners = c.winners.map((w) => e(w.name)).join(' and ');
  const settingsUrl = `${appUrl}/`;

  const facts = [
    factRow('Best play streak', plural(p.bestPlayStreak, 'day')),
    factRow('Best win streak', plural(p.bestWinStreak, 'day')),
    factRow('Fastest solve', p.fastest ? `#${p.fastest.puzzleNumber} in ${plural(p.fastest.guesses, 'guess', 'guesses')}` : '–'),
    factRow('Average guesses', p.averageGuesses != null ? String(p.averageGuesses) : '–'),
  ].join('');

  const companyFacts = [
    factRow('Players', String(c.players)),
    factRow('Games played', String(c.games)),
    factRow('Solve rate', `${c.solveRate}%`),
    c.toughest ? factRow('Toughest word', `${e(c.toughest.answer.toUpperCase())} (#${c.toughest.puzzleNumber}, ${c.toughest.solveRate}% solved)`) : '',
    c.openingWords[0] ? factRow('Favourite first guess', `${e(c.openingWords[0].word.toUpperCase())} (${plural(c.openingWords[0].count, 'time')})`) : '',
  ].join('');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${e(subject)}</title></head>
<body style="margin:0;padding:0;background:${MIST};">
<div style="display:none;max-height:0;overflow:hidden;">${p.rank === 1 ? 'You topped the leaderboard!' : `${ordinal(p.rank)} of ${c.players}, ${plural(p.points, 'point')}.`} Here's your month in QWordle.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${MIST};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;">

  <tr><td style="background:${BLUE};padding:26px 32px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="36" height="36" align="center" style="background:#ffffff;border-radius:8px;border-bottom:4px solid #89cca1;font-family:${FONT};font-size:24px;font-weight:bold;color:${BLUE};">Q</td></tr></table></td>
      <td style="padding-left:6px;font-family:${FONT};font-size:26px;font-weight:bold;color:#ffffff;">Wordle</td>
    </tr></table>
    <div style="font-family:${FONT};font-size:15px;color:#dbe6f3;padding-top:6px;">Your ${e(c.monthLabel)} roundup</div>
  </td></tr>
  <tr><td height="6" style="background:${GREEN};line-height:6px;font-size:0;">&nbsp;</td></tr>

  <tr><td style="padding:28px 32px 6px;font-family:${FONT};font-size:17px;line-height:26px;color:${INK};">
    Hi ${e(p.firstName)},<br>${headline(c, p)}
  </td></tr>

  <tr><td style="padding:12px 26px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      ${statTile(String(p.points), 'Points')}
      ${statTile(`${ordinal(p.rank)}`, `of ${c.players}`, p.rank <= 3 ? ORANGE : BLUE)}
      ${statTile(`${p.winPercent}%`, 'Won')}
      ${statTile(`${p.played}/${c.puzzleDays}`, 'Played')}
    </tr></table>
  </td></tr>

  ${heading('Your month')}
  <tr><td style="padding:0 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${facts}</table></td></tr>

  ${heading('Guess distribution')}
  <tr><td style="padding:0 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${distribution(p)}</table></td></tr>

  ${heading('Company leaderboard')}
  ${winners ? `<tr><td style="padding:0 32px 12px;font-family:${FONT};font-size:14px;color:${TEXT};">Congratulations to <strong style="color:${INK};">${winners}</strong>, ${c.winners.length > 1 ? 'joint winners' : 'winner'} of ${e(c.monthLabel)}.</td></tr>` : ''}
  <tr><td style="padding:0 32px;">${leaderboard(c, p)}</td></tr>
  <tr><td style="padding:12px 32px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${companyFacts}</table></td></tr>

  <tr><td align="center" style="padding:30px 32px 32px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td align="center" style="background:${BLUE};border-radius:8px;">
        <a href="${e(appUrl)}" style="display:inline-block;padding:14px 30px;font-family:${FONT};font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">Play today's puzzle</a>
      </td>
    </tr></table>
  </td></tr>

  <tr><td style="background:#f6f6f8;padding:18px 32px;font-family:${FONT};font-size:12px;line-height:18px;color:${TEXT};">
    You're getting this because you played QWordle in ${e(c.monthLabel)}. To stop these emails, turn off <strong>Monthly email</strong> in the game's <a href="${e(settingsUrl)}" style="color:${BLUE};">Settings</a>.<br>QWordle · Qualco UK
  </td></tr>

</table>
</td></tr>
</table>
</body></html>`;

  const text = [
    `QWordle: your ${c.monthLabel} roundup`,
    '',
    `Hi ${p.firstName},`,
    p.rank === 1 ? `You won ${c.monthLabel} with ${plural(p.points, 'point')}!` : `You finished ${ordinal(p.rank)} of ${c.players} with ${plural(p.points, 'point')}.`,
    '',
    `Played ${p.played}/${c.puzzleDays} · Won ${p.winPercent}% · Best play streak ${plural(p.bestPlayStreak, 'day')} · Best win streak ${plural(p.bestWinStreak, 'day')}`,
    p.fastest ? `Fastest solve: #${p.fastest.puzzleNumber} in ${plural(p.fastest.guesses, 'guess', 'guesses')}` : '',
    '',
    'Guesses: ' + p.distribution.map((n, i) => `${i + 1}:${n}`).join('  ') + `  (of ${MAX_GUESSES})`,
    '',
    'Company leaderboard',
    ...c.top.map((r) => `${r.rank}. ${r.name} - ${r.points}`),
    c.toughest ? `Toughest word: ${c.toughest.answer.toUpperCase()} (${c.toughest.solveRate}% solved)` : '',
    '',
    `Play today's puzzle: ${appUrl}`,
    '',
    "To stop these emails, turn off Monthly email in the game's Settings.",
  ]
    .filter((l, i, a) => l !== '' || a[i - 1] !== '')
    .join('\n');

  return { subject, html, text };
}
