import { app } from '@azure/functions';
import { gameDeps } from '../game/deps.js';
import { getLeaderboard, getSettings, getRecap, getStats, getToday, submitGuess, updateSettings } from '../game/service.js';
import { withUser } from '../lib/handler.js';

app.http('today', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'today',
  handler: withUser((user) => getToday(gameDeps(), user)),
});

app.http('guess', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'guess',
  handler: withUser(async (user, req) => {
    const body = (await req.json().catch(() => ({}))) as { guess?: unknown; hardMode?: unknown };
    // Identity comes only from the principal; anything else in the body is ignored.
    return submitGuess(gameDeps(), user, { guess: body.guess, hardMode: body.hardMode });
  }),
});

app.http('stats', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'stats',
  handler: withUser((user) => getStats(gameDeps(), user)),
});

app.http('recap', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'recap',
  handler: withUser((user) => getRecap(gameDeps(), user)),
});

app.http('leaderboard', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'leaderboard',
  handler: withUser((user, req) =>
    getLeaderboard(gameDeps(), user, { range: req.query.get('range'), scope: req.query.get('scope') }),
  ),
});

app.http('settings', {
  methods: ['GET', 'PUT'],
  authLevel: 'anonymous',
  route: 'settings',
  handler: withUser(async (user, req) => {
    if (req.method === 'GET') return getSettings(gameDeps(), user);
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    return updateSettings(gameDeps(), user, body && typeof body === 'object' ? body : {});
  }),
});
