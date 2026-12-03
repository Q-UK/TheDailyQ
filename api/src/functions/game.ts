import { app } from '@azure/functions';
import { gameDeps } from '../game/deps.js';
import { getLeaderboard, getStats, getToday, submitGuess } from '../game/service.js';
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

app.http('leaderboard', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'leaderboard',
  handler: withUser((user, req) =>
    getLeaderboard(gameDeps(), user, { range: req.query.get('range'), scope: req.query.get('scope') }),
  ),
});
