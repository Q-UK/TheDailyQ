import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALLOWED_GUESSES } from '../words/allowed';
import { ANSWERS } from '../words/answers';
import { MemoryStore } from '../game/memoryStore';
import { getToday, type GameDeps } from '../game/service';
import type { BotConfig } from '../jobs/config';
import { handleActivity, type Activity } from './bot';
import { isTeamsServiceUrl, resetBotTokenCache, verifyBotRequest } from './connector';

const bot: BotConfig = { appId: 'bot-app', appSecret: 'secret', tenantId: 'tenant-1' };
const SERVICE = 'https://smba.trafficmanager.net/uk/';

describe('verifyBotRequest', () => {
  let keys: ReturnType<typeof createLocalJWKSet>;
  let sign: (claims: Record<string, unknown>, opts?: { iss?: string; aud?: string }) => Promise<string>;

  beforeAll(async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] });
    sign = (claims, opts = {}) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
        .setIssuer(opts.iss ?? 'https://api.botframework.com')
        .setAudience(opts.aud ?? bot.appId)
        .setIssuedAt()
        .setExpirationTime('10m')
        .sign(privateKey);
  });

  it('accepts a Bot Framework token for our bot and this service URL', async () => {
    const t = await sign({ serviceurl: 'https://smba.trafficmanager.net/uk' });
    expect(await verifyBotRequest(`Bearer ${t}`, SERVICE, bot, keys)).toBe(true);
  });

  it('refuses missing, wrong-audience, wrong-issuer and wrong-service tokens', async () => {
    expect(await verifyBotRequest(null, SERVICE, bot, keys)).toBe(false);
    expect(await verifyBotRequest(`Bearer ${await sign({ serviceurl: SERVICE }, { aud: 'someone-else' })}`, SERVICE, bot, keys)).toBe(false);
    expect(await verifyBotRequest(`Bearer ${await sign({ serviceurl: SERVICE }, { iss: 'https://evil.example' })}`, SERVICE, bot, keys)).toBe(false);
    expect(await verifyBotRequest(`Bearer ${await sign({ serviceurl: 'https://smba.trafficmanager.net/emea/' })}`, SERVICE, bot, keys)).toBe(false);
  });

  it('only allows Teams service URLs', () => {
    expect(isTeamsServiceUrl(SERVICE)).toBe(true);
    expect(isTeamsServiceUrl('https://smba.trafficmanager.net.evil.example/')).toBe(false);
    expect(isTeamsServiceUrl('http://smba.trafficmanager.net/uk/')).toBe(false);
  });
});

describe('handleActivity', () => {
  let store: MemoryStore;
  let deps: GameDeps;
  let replies: { url: string; text: string }[];
  let fetchMock: typeof fetch;

  beforeEach(() => {
    resetBotTokenCache();
    store = new MemoryStore();
    deps = { store, seed: 's', answers: ANSWERS, allowedGuesses: new Set(ALLOWED_GUESSES), now: () => new Date('2026-12-14T12:00:00Z') };
    replies = [];
    fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.startsWith('https://login.microsoftonline.com/')) return Response.json({ access_token: 't', expires_in: 3600 });
      if (u.includes('/members/')) return Response.json({ email: 'ann@qualco.co.uk' });
      replies.push({ url: u, text: JSON.parse(String(init?.body)).text });
      return new Response(null, { status: 201 });
    }) as unknown as typeof fetch;
  });

  const ctx = () => ({ deps, bot, fetch: fetchMock, appUrl: 'https://dailyq.example' });
  const activity = (a: Partial<Activity>): Activity => ({
    type: 'message',
    channelId: 'msteams',
    serviceUrl: SERVICE,
    from: { id: '29:ann', aadObjectId: 'ann' },
    recipient: { id: '28:bot' },
    conversation: { id: 'a:ann', conversationType: 'personal' },
    channelData: { tenant: { id: 'tenant-1' } },
    ...a,
  });

  it('saves the chat and says hello when installed, and forgets it when removed', async () => {
    await handleActivity(ctx(), activity({ type: 'installationUpdate', action: 'add' }));
    expect(store.teams.get('ann')).toEqual({ aadObjectId: 'ann', email: 'ann@qualco.co.uk', conversationId: 'a:ann', serviceUrl: SERVICE });
    expect(replies[0]!.text).toContain("I'm the **QWordle** bot");
    await handleActivity(ctx(), activity({ type: 'installationUpdate', action: 'remove' }));
    expect(store.teams.has('ann')).toBe(false);
  });

  it('turns reminders off and on with stop and start', async () => {
    await getToday(deps, { userId: 'ann', userDetails: 'ann@qualco.co.uk', name: 'Ann', roles: ['authenticated'] });
    await handleActivity(ctx(), activity({ text: '<at>QWordle</at> STOP ' }));
    expect((await store.getSettings('ann')).teamsReminder).toBe(false);
    expect(replies.at(-1)!.text).toContain('Reminders are off');
    await handleActivity(ctx(), activity({ text: 'start' }));
    expect((await store.getSettings('ann')).teamsReminder).toBe(true);
    await handleActivity(ctx(), activity({ text: 'hello' }));
    expect(replies.at(-1)!.text).toContain('**stop**: turn reminders off');
  });

  it('tells people who have never played to play first', async () => {
    await handleActivity(ctx(), activity({ text: 'stop', from: { id: '29:zed', aadObjectId: 'zed' } }));
    expect(replies.at(-1)!.text).toContain("You haven't played yet");
  });

  it('ignores other tenants, channels, group chats and non-Teams service URLs', async () => {
    for (const a of [
      activity({ channelData: { tenant: { id: 'other' } } }),
      activity({ channelId: 'webchat' }),
      activity({ conversation: { id: 'g', conversationType: 'groupChat' } }),
      activity({ serviceUrl: 'https://evil.example/' }),
    ]) {
      await handleActivity(ctx(), a);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.teams.size).toBe(0);
  });
});
