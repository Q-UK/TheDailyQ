import { MAX_GUESSES } from '@qualco-wordle/engine';

export interface ReminderInput {
  puzzleNumber: number;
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

/** Adaptive Card message for a Teams Workflows webhook. */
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
            { type: 'TextBlock', text: `The Daily Q #${r.puzzleNumber} is live`, size: 'Large', weight: 'Bolder', wrap: true },
            { type: 'TextBlock', text: "Five letters, six guesses. Take a break and play today's word.", wrap: true, spacing: 'None', isSubtle: true },
          ],
        },
      ],
    },
    { type: 'TextBlock', text: today, wrap: true, spacing: 'Medium' },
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

  return {
    type: 'message',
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
