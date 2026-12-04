import { expect, test } from '@playwright/test';
import { newUser, signIn, nameFromEmail } from './auth';
import { afterReveal, guess, todaysPuzzle, wrongGuesses } from './game';

test('challenge a colleague, they accept, and the head-to-head is scored', async ({ browser }) => {
  // Bob has to have signed in once to be findable.
  const bob = newUser('rivb');
  const bobContext = await browser.newContext();
  await signIn(bobContext, bob);
  const bobPage = await bobContext.newPage();
  await bobPage.goto('/');
  await expect(bobPage.getByRole('button', { name: 'Rivals', exact: true })).toBeVisible();

  // Ann finds Bob and challenges him.
  const ann = newUser('riva');
  const annContext = await browser.newContext();
  await signIn(annContext, ann);
  const annPage = await annContext.newPage();
  await annPage.goto('/');
  await annPage.getByRole('button', { name: 'Rivals', exact: true }).click();
  const annRivals = annPage.getByRole('dialog', { name: 'Rivals' });
  await annRivals.getByLabel('Search colleagues').fill(bob.userId);
  const result = annRivals.getByRole('list', { name: 'Search results' }).getByRole('listitem').filter({ hasText: nameFromEmail(bob.userDetails) });
  await result.getByRole('button', { name: 'Challenge' }).click();
  await expect(annRivals.getByTestId('outgoing')).toContainText(nameFromEmail(bob.userDetails));
  await annPage.keyboard.press('Escape');

  // Bob sees the invite (dot on the button) and accepts.
  await bobPage.reload();
  await bobPage.getByRole('button', { name: 'Rivals (1 new invite)' }).click();
  const bobRivals = bobPage.getByRole('dialog', { name: 'Rivals' });
  await expect(bobRivals.getByTestId('invite')).toContainText(nameFromEmail(ann.userDetails));
  await bobRivals.getByRole('button', { name: 'Accept' }).click();
  await expect(bobRivals.getByTestId('rival')).toContainText(`You vs ${nameFromEmail(ann.userDetails)}`);
  await bobPage.keyboard.press('Escape');

  // Both play: Ann in one guess (6 points), Bob in two (5).
  const puzzle = await todaysPuzzle(annPage);
  await guess(annPage, puzzle.answer);
  await expect(annPage.getByRole('dialog', { name: 'Statistics' })).toBeVisible({ timeout: 6000 });
  await annPage.keyboard.press('Escape');
  await guess(bobPage, wrongGuesses(puzzle.answer, 1)[0]!);
  await afterReveal(bobPage);
  await guess(bobPage, puzzle.answer);
  await expect(bobPage.getByRole('dialog', { name: 'Statistics' })).toBeVisible({ timeout: 6000 });

  // Ann won the day.
  await annPage.getByRole('button', { name: 'Rivals', exact: true }).click();
  const card = annRivals.getByTestId('rival');
  await expect(card.getByTestId('rival-won')).toHaveText('1');
  await expect(card.getByTestId('rival-lost')).toHaveText('0');
  await expect(card).toContainText('You lead');
  await expect(card).toContainText('points 6–5');

  await annContext.close();
  await bobContext.close();
});
