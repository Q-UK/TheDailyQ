import { expect, test } from '@playwright/test';
import { newUser, signIn } from './auth';
import { afterReveal, guess, hardModePair, todaysPuzzle, wrongGuesses } from './game';

test.describe('playing a game', () => {
  test('win in three, see stats and streaks, share the grid', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await signIn(context, newUser('win'));
    await page.goto('/');
    const puzzle = await todaysPuzzle(page);
    await expect(page.getByRole('heading', { name: new RegExp(`The Daily Q\\s*#${puzzle.number}$`) })).toBeVisible();

    const [a, b] = wrongGuesses(puzzle.answer, 2);
    for (const w of [a!, b!]) {
      const res = page.waitForResponse('**/api/guess');
      await guess(page, w);
      // Security rule: no answer in responses while the game is in progress.
      expect(await (await res).json()).not.toHaveProperty('answer');
      await afterReveal(page);
    }
    await guess(page, puzzle.answer);

    const stats = page.getByRole('dialog', { name: 'Statistics' });
    await expect(stats).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId('confetti')).toHaveCount(0); // only for 1 or 2 guesses
    await expect(stats).toContainText('Played');
    await expect(page.getByTestId('play-streak')).toHaveText(/1/);
    await expect(page.getByTestId('win-streak')).toHaveText(/1/);
    await expect(stats).toContainText('+4'); // 3 guesses = 4 points

    // How today went across the company, shown only after finishing.
    const recap = page.getByTestId('day-recap');
    await expect(recap).toContainText('Today at Qualco');
    await expect(recap).toContainText(/\d+ of \d+ players? solved it/);
    await expect(recap).not.toContainText(puzzle.answer.toUpperCase());

    await stats.getByRole('button', { name: /Share/ }).click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text.split('\n')[0]).toBe(`The Daily Q #${puzzle.number} 3/6`);
    expect(text).not.toContain(puzzle.answer);
    expect(text.trim().split('\n').slice(-1)[0]).toBe('🟩🟩🟩🟩🟩');
  });

  test('rejects short words and words not in the list', async ({ page, context }) => {
    await signIn(context, newUser('invalid'));
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /#\d+$/ })).toBeVisible();
    await guess(page, 'cat');
    await expect(page.getByRole('status')).toContainText('Not enough letters');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await guess(page, 'qzxqz');
    await expect(page.getByRole('status')).toContainText('Not in word list');
  });

  test('a loss reveals the answer, and the finished game survives a reload', async ({ page, context }) => {
    await signIn(context, newUser('loss'));
    await page.goto('/');
    const puzzle = await todaysPuzzle(page);
    for (const w of wrongGuesses(puzzle.answer, 6)) {
      await guess(page, w);
      await afterReveal(page);
    }
    await expect(page.getByRole('status')).toContainText(puzzle.answer.toUpperCase());
    await expect(page.getByRole('dialog', { name: 'Statistics' })).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId('win-streak')).toHaveText(/0/);
    await expect(page.getByTestId('play-streak')).toHaveText(/1/);

    await page.reload();
    await expect(page.getByRole('img', { name: /, (correct|in the word|not in the word)/ })).toHaveCount(30);
    await expect(page.getByRole('button', { name: 'Enter' })).toBeDisabled();
  });

  test('guesses so far are kept after a reload', async ({ page, context }) => {
    await signIn(context, newUser('reload'));
    await page.goto('/');
    const puzzle = await todaysPuzzle(page);
    const [w] = wrongGuesses(puzzle.answer, 1);
    await guess(page, w!);
    await afterReveal(page);
    await page.reload();
    await expect(page.getByRole('img', { name: new RegExp(`^${w![0]!.toUpperCase()}, `) }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enter' })).toBeEnabled();
  });

  test('hard mode is chosen before the first guess and enforced', async ({ page, context }) => {
    await signIn(context, newUser('hard'));
    await page.goto('/');
    const puzzle = await todaysPuzzle(page);
    const [first, breaker] = hardModePair(puzzle.answer);

    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('switch', { name: 'Hard mode' }).click();
    await page.keyboard.press('Escape');

    await guess(page, first);
    await afterReveal(page);
    await guess(page, breaker);
    await expect(page.getByRole('status')).toContainText(/must be|must contain/);

    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('switch', { name: 'Hard mode' })).toBeDisabled();
  });
});
