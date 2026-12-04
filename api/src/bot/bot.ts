import type { GameDeps } from '../game/service.js';
import type { BotConfig } from '../jobs/config.js';
import { isTeamsServiceUrl, memberEmail, sendToConversation } from './connector.js';

/** The parts of a Bot Framework activity we use. */
export interface Activity {
  type: string;
  action?: string;
  text?: string;
  channelId?: string;
  serviceUrl?: string;
  from?: { id: string; aadObjectId?: string; name?: string };
  recipient?: { id: string };
  conversation?: { id: string; conversationType?: string; tenantId?: string };
  channelData?: { tenant?: { id?: string } };
  membersAdded?: { id: string }[];
}

export interface BotContext {
  deps: GameDeps;
  bot: BotConfig;
  fetch: typeof fetch;
  appUrl: string;
}

const HELP = (appUrl: string) =>
  [
    "I'm the **Daily Q** bot. On puzzle days I send you a reminder at lunchtime if you haven't played yet.",
    '',
    '- **stop**: turn reminders off',
    '- **start**: turn them back on',
    '',
    `You can also change this in Settings in the game: ${appUrl}`,
  ].join('\n');

/** What the person typed, without any @mention and in lower case. */
const command = (text = '') =>
  text
    .replace(/<at>.*?<\/at>/g, '')
    .trim()
    .toLowerCase();

/**
 * Handles one activity from Teams. Only personal (1:1) chats in our tenant are
 * served; everything else is ignored. The caller has already checked the token.
 */
export async function handleActivity(ctx: BotContext, a: Activity): Promise<void> {
  const { deps, bot } = ctx;
  const tenant = a.channelData?.tenant?.id ?? a.conversation?.tenantId;
  if (a.channelId !== 'msteams' || tenant !== bot.tenantId) return;
  if (a.conversation?.conversationType !== 'personal' || !a.serviceUrl || !isTeamsServiceUrl(a.serviceUrl)) return;
  const aadObjectId = a.from?.aadObjectId;
  if (!aadObjectId || !a.from || !a.conversation.id) return;

  const conversationId = a.conversation.id;
  const reply = (text: string) => sendToConversation(bot, ctx.fetch, a.serviceUrl!, conversationId, { text, textFormat: 'markdown' });
  const remember = async () => {
    const email = await memberEmail(bot, ctx.fetch, a.serviceUrl!, conversationId, a.from!.id);
    await deps.store.saveTeamsConversation({ aadObjectId, email, conversationId, serviceUrl: a.serviceUrl! });
    return email;
  };

  if (a.type === 'installationUpdate') {
    if (a.action?.startsWith('remove')) {
      await deps.store.deleteTeamsConversation(aadObjectId);
      return;
    }
    await remember();
    if (a.action === 'add') await reply(`👋 Hi! ${HELP(ctx.appUrl)}`);
    return;
  }

  if (a.type === 'conversationUpdate') {
    // Some installs only send this. Save the chat; the welcome comes with installationUpdate.
    if (a.membersAdded?.some((m) => m.id === a.recipient?.id)) await remember();
    return;
  }

  if (a.type !== 'message') return;
  const email = await remember();
  const cmd = command(a.text);
  if (cmd !== 'stop' && cmd !== 'start') {
    await reply(HELP(ctx.appUrl));
    return;
  }
  const userId = await deps.store.findUserForTeams(aadObjectId, email);
  if (!userId) {
    await reply(`You haven't played yet, so there's nothing to change. Sign in and play: ${ctx.appUrl}`);
    return;
  }
  const on = cmd === 'start';
  await deps.store.updateSettings(userId, { teamsReminder: on });
  await reply(
    on
      ? "✅ Reminders are on. I'll message you at lunchtime on puzzle days you haven't played yet. Reply **stop** to turn them off."
      : "🔕 Reminders are off. Reply **start** any time to turn them back on.",
  );
}
