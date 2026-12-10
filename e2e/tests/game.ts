import { expect, type Page } from '@playwright/test';
import { score, type Colour } from '../../packages/engine/src/index';
import { answerFor } from '../../api/src/lib/answer';
import { ALLOWED_GUESSES } from '../../api/src/words/allowed';
import { ANSWERS } from '../../api/src/words/answers';

/** Seed from api/local.settings.example.json (local dev and CI only). */
const LOCAL_SEED = 'local-dev-seed';

/** Today's puzzle number and answer, worked out the same way the local API does. */
export async function todaysPuzzle(page: Page) {
  const res = await page.request.get('/api/today');
  const today = (await res.json()) as { puzzleNumber: number | null };
  expect(today.puzzleNumber, 'the local API should have a puzzle today (test clock)').not.toBeNull();
  const n = today.puzzleNumber!;
  // Wait for the page to show the puzzle too: keys typed before the game loads are ignored.
  await expect(page.getByRole('heading', { name: new RegExp(`#${n}$`) })).toBeVisible();
  return { number: n, answer: answerFor(n, LOCAL_SEED, ANSWERS) };
}

/** Valid guesses that are not the answer (and share no letters with it, if possible). */
export function wrongGuesses(answer: string, count: number): string[] {
  const letters = new Set(answer);
  const clean = ALLOWED_GUESSES.filter((w) => w !== answer && ![...w].some((l) => letters.has(l)));
  const pool = clean.length >= count ? clean : ALLOWED_GUESSES.filter((w) => w !== answer);
  return pool.slice(0, count);
}

/** A first guess that reveals at least one green, and a second guess that ignores it. */
export function hardModePair(answer: string): [string, string] {
  for (const w of ALLOWED_GUESSES) {
    if (w === answer) continue;
    const colours: Colour[] = score(w, answer);
    const i = colours.indexOf('correct');
    if (i < 0) continue;
    const breaker = ALLOWED_GUESSES.find((v) => v !== answer && v[i] !== w[i] && !v.includes(w[i]!));
    if (breaker) return [w, breaker];
  }
  throw new Error('no hard-mode pair found');
}

const revealedTiles = (page: Page) => page.getByLabel('Guesses').getByRole('img', { name: /, (correct|in the word|not in the word)/ });
/** Revealed tiles expected once the latest guess is shown, per page. */
const expectedTiles = new WeakMap<Page, number>();

export async function guess(page: Page, word: string) {
  expectedTiles.set(page, (await revealedTiles(page).count()) + word.length);
  await page.keyboard.type(word);
  await page.keyboard.press('Enter');
}

/**
 * Waits until the last guess has been scored and its row has finished
 * revealing, so the next guess isn't typed while input is locked. (A fixed
 * wait here made tests flaky on slow runners.)
 */
export async function afterReveal(page: Page) {
  const expected = expectedTiles.get(page);
  if (expected !== undefined) await expect(revealedTiles(page)).toHaveCount(expected, { timeout: 10_000 });
  await expect(page.getByLabel('Guesses')).toHaveAttribute('data-busy', 'false', { timeout: 10_000 });
}
