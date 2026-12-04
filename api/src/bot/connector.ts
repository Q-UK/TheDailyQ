import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { BotConfig } from '../jobs/config.js';

/** Bot Framework (Teams) connector: verifying incoming calls and sending messages. */

const BOT_ISSUER = 'https://api.botframework.com';
const BOT_JWKS = 'https://login.botframework.com/v1/.well-known/keys';

/** Teams only ever calls from these hosts. Anything else is refused, so a stored URL can't point our token elsewhere. */
export function isTeamsServiceUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'smba.trafficmanager.net' || u.hostname.endsWith('.smba.trafficmanager.net'));
  } catch {
    return false;
  }
}

let jwks: JWTVerifyGetKey | undefined;

/**
 * Checks the Bearer token on a call from Teams: signed by the Bot Framework,
 * issued for our bot, and for the service URL the activity claims to come from.
 */
export async function verifyBotRequest(
  authorization: string | null,
  serviceUrl: string | undefined,
  bot: BotConfig,
  keys: JWTVerifyGetKey = (jwks ??= createRemoteJWKSet(new URL(BOT_JWKS))),
): Promise<boolean> {
  const token = authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !serviceUrl) return false;
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: BOT_ISSUER, audience: bot.appId, clockTolerance: 300 });
    const claimed = typeof payload.serviceurl === 'string' ? payload.serviceurl : payload.serviceUrl;
    return typeof claimed === 'string' && trimSlash(claimed) === trimSlash(serviceUrl);
  } catch {
    return false;
  }
}

const trimSlash = (s: string) => s.replace(/\/+$/, '');

let cached: { token: string; expires: number; appId: string } | undefined;

/** App-only token for calling the Bot Connector, cached until shortly before it expires. */
async function botToken(bot: BotConfig, f: typeof fetch): Promise<string> {
  if (cached && cached.appId === bot.appId && cached.expires > Date.now() + 60_000) return cached.token;
  const res = await f(`https://login.microsoftonline.com/${encodeURIComponent(bot.tenantId)}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: bot.appId,
      client_secret: bot.appSecret,
      scope: 'https://api.botframework.com/.default',
    }),
  });
  if (!res.ok) throw new Error(`Bot token request failed: ${res.status}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: body.access_token, expires: Date.now() + body.expires_in * 1000, appId: bot.appId };
  return body.access_token;
}

/** For tests. */
export function resetBotTokenCache() {
  cached = undefined;
}

export class TeamsSendError extends Error {
  constructor(public status: number) {
    super(`Teams returned ${status}`);
  }
  /** The person removed the app or left the organisation: forget the conversation. */
  get gone() {
    return this.status === 403 || this.status === 404;
  }
}

async function connector(bot: BotConfig, f: typeof fetch, serviceUrl: string, path: string, init: RequestInit = {}) {
  if (!isTeamsServiceUrl(serviceUrl)) throw new Error(`Refusing non-Teams service URL ${serviceUrl}`);
  const res = await f(`${trimSlash(serviceUrl)}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await botToken(bot, f)}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new TeamsSendError(res.status);
  return res;
}

export async function sendToConversation(bot: BotConfig, f: typeof fetch, serviceUrl: string, conversationId: string, activity: object) {
  await connector(bot, f, serviceUrl, `v3/conversations/${encodeURIComponent(conversationId)}/activities`, {
    method: 'POST',
    body: JSON.stringify({ type: 'message', ...activity }),
  });
}

/** The person's email/UPN, for matching to a player who signed in before. Null if Teams won't say. */
export async function memberEmail(bot: BotConfig, f: typeof fetch, serviceUrl: string, conversationId: string, memberId: string) {
  try {
    const res = await connector(bot, f, serviceUrl, `v3/conversations/${encodeURIComponent(conversationId)}/members/${encodeURIComponent(memberId)}`);
    const m = (await res.json()) as { email?: string; userPrincipalName?: string };
    return m.email || m.userPrincipalName || null;
  } catch {
    return null;
  }
}
