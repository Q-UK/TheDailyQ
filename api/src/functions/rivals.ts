import { app } from '@azure/functions';
import { gameDeps } from '../game/deps.js';
import { inviteRival, listRivals, respondToRival, searchPlayers } from '../game/rivals.js';
import { withUser } from '../lib/handler.js';

app.http('rivals', {
  methods: ['GET', 'POST'],
  authLevel: 'anonymous',
  route: 'rivals',
  handler: withUser(async (user, req) => {
    if (req.method === 'GET') return listRivals(gameDeps(), user);
    const body = (await req.json().catch(() => ({}))) as { handle?: unknown };
    return inviteRival(gameDeps(), user, body.handle);
  }),
});

app.http('rivalAction', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'rivals/{id}/{action}',
  handler: withUser((user, req) => respondToRival(gameDeps(), user, Number(req.params.id), req.params.action ?? '')),
});

app.http('players', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'players',
  handler: withUser((user, req) => searchPlayers(gameDeps(), user, req.query.get('q'))),
});
