import { expect, test } from '@playwright/test';
import { alice, bob, signIn } from './auth';

test.describe('signed out', () => {
  test('shows the sign-in button, which opens the login page', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('The Daily Q');

    const signInLink = page.getByRole('link', { name: 'Sign in with Microsoft' });
    await expect(signInLink).toBeVisible();

    await signInLink.click();
    await expect(page).toHaveURL(/\/\.auth\/login\/aad/);
    await expect(page).toHaveTitle(/Authentication/);
  });

  test('the API refuses anonymous requests', async ({ request }) => {
    const res = await request.get('/api/me', { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    expect(res.headers()['location']).toContain('/.auth/login/aad');
  });
});

test.describe('signed in', () => {
  test('shows the user, as returned by the API', async ({ page, context }) => {
    await signIn(context, alice);

    const me = page.waitForResponse('**/api/me');
    await page.goto('/');
    expect((await me).status()).toBe(200);

    await expect(page.getByText('Signed in as')).toContainText(alice.userDetails);
    await expect(page.getByRole('link', { name: 'Sign out' })).toBeVisible();
  });

  test('each user gets their own identity from the API', async ({ browser }) => {
    for (const user of [alice, bob]) {
      const context = await browser.newContext();
      await signIn(context, user);
      const res = await context.request.get('/api/me');
      expect(await res.json()).toEqual({ userId: user.userId, name: user.userDetails });
      await context.close();
    }
  });
});
