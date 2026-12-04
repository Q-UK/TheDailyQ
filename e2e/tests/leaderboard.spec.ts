import { expect, test } from '@playwright/test';
import { newUser, signIn, nameFromEmail } from './auth';
import { afterReveal, guess, todaysPuzzle, wrongGuesses } from './game';

// Other tests share the in-memory store, so assertions look at specific rows, not the whole board.
test('leaderboard ranks finished games and highlights you', async ({ browser }) => {
  // A colleague wins in one guess first.
  const rivalContext = await browser.newContext();
  const rival = newUser('rival');
  await signIn(rivalContext, rival);
  const rivalPage = await rivalContext.newPage();
  await rivalPage.goto('/');
  const puzzle = await todaysPuzzle(rivalPage);
  await guess(rivalPage, puzzle.answer);
  await expect(rivalPage.getByRole('dialog', { name: 'Statistics' })).toBeVisible({ timeout: 5000 });
  await rivalContext.close();

  // Before finishing, you're not on today's board, but the colleague is (with no answer shown).
  const context = await browser.newContext();
  const me = newUser('me');
  await signIn(context, me);
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'Leaderboard' }).click();
  const board = page.getByRole('dialog', { name: 'Leaderboard' });
  await expect(board.getByRole('listitem').filter({ hasText: nameFromEmail(rival.userDetails) })).toContainText('1/6');
  await expect(board).not.toContainText(puzzle.answer);
  await expect(board.getByTestId('leaderboard-me')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Win in two: 5 points.
  await guess(page, wrongGuesses(puzzle.answer, 1)[0]!);
  await afterReveal(page);
  await guess(page, puzzle.answer);
  // A two-guess solve gets confetti.
  await expect(page.getByTestId('confetti')).toBeAttached({ timeout: 5000 });
  const stats = page.getByRole('dialog', { name: 'Statistics' });
  await expect(stats).toBeVisible({ timeout: 5000 });
  await stats.getByRole('button', { name: 'See the leaderboard' }).click();

  const mine = board.getByTestId('leaderboard-me');
  await expect(mine).toContainText('(you)');
  await expect(mine).toContainText('2/6');
  await expect(mine).toContainText('5');

  // Week and all time include today's game too.
  for (const tab of ['Week', 'Month', 'All time']) {
    await board.getByRole('tab', { name: tab }).click();
    await expect(board.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
    await expect(mine).toContainText('1/1 won');
  }
  await context.close();
});
