import type { BrowserContext } from '@playwright/test';

export interface TestUser {
  userId: string;
  userDetails: string;
}

export const alice: TestUser = { userId: 'e2e-alice', userDetails: 'alice@qualco.co.uk' };
export const bob: TestUser = { userId: 'e2e-bob', userDetails: 'bob@qualco.co.uk' };

/**
 * Signs a user in through the SWA emulator by setting the cookie its mock
 * login form would set. The emulator turns it into the x-ms-client-principal
 * header for the API, exactly as Entra sign-in does in Azure.
 */
let counter = 0;

/** A fresh user, so tests never share games (the in-memory store lives for the whole run). */
export function newUser(label: string): TestUser {
  const id = `e2e-${label}-${Date.now()}-${counter++}`;
  return { userId: id, userDetails: `${id}@qualco.co.uk` };
}

export async function signIn(context: BrowserContext, user: TestUser, opts: { seenHelp?: boolean } = { seenHelp: true }) {
  if (opts.seenHelp) {
    await context.addInitScript(() => localStorage.setItem('dailyq.seenHelp', '1'));
  }
  const principal = {
    identityProvider: 'aad',
    userId: user.userId,
    userDetails: user.userDetails,
    userRoles: ['anonymous', 'authenticated'],
    claims: [],
  };
  await context.addCookies([
    {
      name: 'StaticWebAppsAuthCookie',
      value: Buffer.from(JSON.stringify(principal)).toString('base64'),
      url: 'http://localhost:4280',
    },
  ]);
}

/** Mirrors api/src/game/store.ts nameFromEmail. */
export const nameFromEmail = (email: string) =>
  (email.split('@')[0] ?? '')
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
