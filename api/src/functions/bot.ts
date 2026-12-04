import { app, type HttpRequest, type HttpResponseInit, type InvocationContext } from '@azure/functions';
import { handleActivity, type Activity } from '../bot/bot.js';
import { verifyBotRequest } from '../bot/connector.js';
import { gameDeps } from '../game/deps.js';
import { jobConfig } from '../jobs/config.js';

/**
 * Messages from Teams to the Daily Q bot. The SWA route is anonymous because
 * Teams can't sign in; the Bot Framework token is checked here instead.
 */
app.http('botMessages', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'bot/messages',
  handler: async (req: HttpRequest, ctx: InvocationContext): Promise<HttpResponseInit> => {
    const cfg = jobConfig();
    if (!cfg.bot) return { status: 503, jsonBody: { error: 'not_configured' } };
    let activity: Activity;
    try {
      activity = (await req.json()) as Activity;
    } catch {
      return { status: 400 };
    }
    if (!(await verifyBotRequest(req.headers.get('authorization'), activity?.serviceUrl, cfg.bot))) return { status: 401 };
    try {
      await handleActivity({ deps: gameDeps(), bot: cfg.bot, fetch: cfg.fetch, appUrl: cfg.appUrl }, activity);
    } catch (e) {
      ctx.error(e);
      return { status: 500 };
    }
    return { status: 200 };
  },
});
