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
export async function signIn(context: BrowserContext, user: TestUser) {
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
