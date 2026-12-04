import { MAX_GUESSES } from '@qualco-wordle/engine';

export interface ReminderInput {
  puzzleNumber: number;
  /** The person being reminded. */
  firstName: string;
  /** Their current play streak (consecutive puzzle days played, up to yesterday). */
  playStreak: number;
  players: number;
  solved: number;
  appUrl: string;
  yesterday?: {
    puzzleNumber: number;
    answer: string;
    players: number;
    solved: number;
    top: { name: string; guesses: number | null; points: number }[];
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function streakLine(n: number) {
  if (n >= 2) return `🔥 You're on a ${n}-day streak. Play today to keep it going.`;
  if (n === 1) return '🔥 You played last time. Make it two in a row.';
  return 'Start a new streak today.';
}

/** A personal Adaptive Card, sent by the bot in each person's 1:1 chat. */
export function reminderMessage(r: ReminderInput) {
  const today =
    r.players === 0
      ? 'Nobody has played yet. Be the first!'
      : `${plural(r.players, 'colleague')} ${r.players === 1 ? 'has' : 'have'} played so far, and ${r.solved} solved it.`;

  const body: unknown[] = [
    {
      type: 'ColumnSet',
      columns: [
        {
          type: 'Column',
          width: 'auto',
          verticalContentAlignment: 'Center',
          items: [{ type: 'TextBlock', text: 'Q', size: 'ExtraLarge', weight: 'Bolder', color: 'Accent' }],
        },
        {
          type: 'Column',
          width: 'stretch',
          items: [
            { type: 'TextBlock', text: `Hi ${r.firstName}, The Daily Q #${r.puzzleNumber} is waiting`, size: 'Large', weight: 'Bolder', wrap: true },
            { type: 'TextBlock', text: "Five letters, six guesses. Take a break and play today's word.", wrap: true, spacing: 'None', isSubtle: true },
          ],
        },
      ],
    },
    { type: 'TextBlock', text: streakLine(r.playStreak), wrap: true, spacing: 'Medium', weight: 'Bolder' },
    { type: 'TextBlock', text: today, wrap: true, spacing: 'Small' },
  ];

  const y = r.yesterday;
  if (y) {
    const top = y.top
      .map((p, i) => `${['🥇', '🥈', '🥉'][i]} ${p.name} (${p.guesses ? `${p.guesses}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`})`)
      .join('   ');
    body.push(
      { type: 'TextBlock', text: `Yesterday (#${y.puzzleNumber})`, weight: 'Bolder', spacing: 'Large', separator: true },
      {
        type: 'FactSet',
        facts: [
          { title: 'Word', value: y.answer.toUpperCase() },
          { title: 'Solved', value: `${y.solved} of ${y.players}` },
          ...(top ? [{ title: 'Top', value: top }] : []),
        ],
      },
    );
  }

  body.push({ type: 'TextBlock', text: 'Reply **stop** to turn off these reminders.', wrap: true, size: 'Small', isSubtle: true, spacing: 'Large' });

  return {
    type: 'message',
    summary: `The Daily Q #${r.puzzleNumber} is waiting`,
    attachments: [
      {
        contentType: 'application/vnd.microsoft.card.adaptive',
        content: {
          $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
          type: 'AdaptiveCard',
          version: '1.4',
          body,
          actions: [{ type: 'Action.OpenUrl', title: 'Play now', url: r.appUrl }],
        },
      },
    ],
  };
}

/** Sent instead of the reminder on launch day (puzzle #1), to everyone with the Teams app. */
export function launchMessage(r: { appUrl: string; firstName: string | null; players: number }) {
  const hi = r.firstName ? `Hi ${r.firstName}, ` : '';
  const body: unknown[] = [
    {
      type: 'ColumnSet',
      columns: [
        {
          type: 'Column',
          width: 'auto',
          verticalContentAlignment: 'Center',
          items: [{ type: 'TextBlock', text: 'Q', size: 'ExtraLarge', weight: 'Bolder', color: 'Accent' }],
        },
        {
          type: 'Column',
          width: 'stretch',
          items: [
            { type: 'TextBlock', text: `${hi}The Daily Q starts today 🎉`, size: 'Large', weight: 'Bolder', wrap: true },
            { type: 'TextBlock', text: 'A daily five-letter word game for everyone at Qualco UK.', wrap: true, spacing: 'None', isSubtle: true },
          ],
        },
      ],
    },
    {
      type: 'FactSet',
      spacing: 'Medium',
      facts: [
        { title: '🟩', value: 'Six guesses to find the word. Green is the right letter in the right place, orange is in the word but elsewhere.' },
        { title: '📅', value: 'A new word every weekday, the same for everyone. Weekends and bank holidays never break your streak.' },
        { title: '🏆', value: 'Up to 6 points a day. Climb the daily, weekly and monthly leaderboards, and challenge a colleague in Rivals.' },
      ],
    },
    {
      type: 'TextBlock',
      text: r.players > 0 ? `${r.players} ${r.players === 1 ? 'colleague has' : 'colleagues have'} already played puzzle #1.` : 'Be the first to play puzzle #1.',
      wrap: true,
      weight: 'Bolder',
      spacing: 'Medium',
    },
    { type: 'TextBlock', text: "I'll remind you at lunchtime on days you haven't played. Reply **stop** to turn that off.", wrap: true, size: 'Small', isSubtle: true, spacing: 'Large' },
  ];
  return {
    type: 'message',
    summary: 'The Daily Q starts today',
    attachments: [
      {
        contentType: 'application/vnd.microsoft.card.adaptive',
        content: {
          $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
          type: 'AdaptiveCard',
          version: '1.4',
          body,
          actions: [{ type: 'Action.OpenUrl', title: 'Play puzzle #1', url: r.appUrl }],
        },
      },
    ],
  };
}
