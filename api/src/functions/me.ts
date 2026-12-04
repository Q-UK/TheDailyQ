import { app } from '@azure/functions';
import { gameDeps } from '../game/deps.js';
import { getMe } from '../game/service.js';
import { getPrincipal } from '../lib/principal.js';

app.http('me', {
  methods: ['GET'],
  authLevel: 'anonymous', // SWA route rules enforce sign-in; we re-check the principal below.
  route: 'me',
  handler: async (req) => {
    const user = getPrincipal(req);
    if (!user) return { status: 401 };
    return { jsonBody: await getMe(gameDeps(), user) };
  },
});
