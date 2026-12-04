import { expect, test } from '@playwright/test';
import { alice, bob, nameFromEmail, newUser, signIn } from './auth';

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
  test('shows the game, and the user in settings', async ({ page, context }) => {
    await signIn(context, alice);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /The Daily Q/ })).toBeVisible();
    await expect(page.getByLabel('Keyboard')).toBeVisible();

    await page.getByRole('button', { name: 'Settings' }).click();
    // No name claim in the test cookie, so the name is guessed from the email.
    await expect(page.getByRole('dialog')).toContainText(`Signed in as ${nameFromEmail(alice.userDetails)}`);
    await expect(page.getByRole('link', { name: 'Sign out' })).toBeVisible();
  });

  test('shows how to play on the first visit only', async ({ page, context }) => {
    await signIn(context, bob, { seenHelp: false });
    await page.goto('/');
    await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.getByLabel('Keyboard')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('each user gets their own identity from the API', async ({ browser }) => {
    for (const user of [alice, bob]) {
      const context = await browser.newContext();
      await signIn(context, user);
      const res = await context.request.get('/api/me');
      expect(await res.json()).toEqual({ userId: user.userId, name: nameFromEmail(user.userDetails) });
      await context.close();
    }
  });

  test('the monthly email setting is saved on the server', async ({ page, context }) => {
    await signIn(context, newUser('settings'));
    await page.goto('/');
    await page.getByRole('button', { name: 'Settings' }).click();
    const toggle = page.getByRole('switch', { name: 'Monthly email' });
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    const saved = page.waitForResponse((r) => r.url().includes('/api/settings') && r.request().method() === 'PUT');
    await toggle.click();
    expect((await saved).status()).toBe(200);
    await page.reload();
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('switch', { name: 'Monthly email' })).toHaveAttribute('aria-checked', 'false');
  });
});
