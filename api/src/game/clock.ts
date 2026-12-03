import { LAUNCH_DATE } from '@qualco-wordle/engine';

const DAY_MS = 86_400_000;

export interface Clock {
  now: () => Date;
  /** Set when a test clock is active, for a banner in the UI. */
  description?: string;
}

/**
 * The real clock, or a test clock for local dev, e2e and previews:
 *  - TEST_NOW=2026-12-14T09:00:00Z freezes time (e2e).
 *  - TEST_DAY_OFFSET=<days> | auto shifts the date; 'auto' jumps to launch day
 *    if it's earlier than that (so the game can be played before launch).
 * Never allowed against the production database.
 */
export function makeClock(env: Record<string, string | undefined>, realNow = () => new Date()): Clock {
  const frozen = env.TEST_NOW;
  const offset = env.TEST_DAY_OFFSET;
  if (!frozen && !offset) return { now: realNow };

  if (env.DATABASE_URL?.includes('wordle-prod')) {
    throw new Error('TEST_NOW / TEST_DAY_OFFSET must never be used with the production database');
  }

  if (frozen) {
    const at = new Date(frozen);
    if (Number.isNaN(at.getTime())) throw new Error(`Invalid TEST_NOW: ${frozen}`);
    return { now: () => new Date(at), description: `Test clock: frozen at ${frozen}` };
  }

  let days: number;
  if (offset === 'auto') {
    const untilLaunch = Math.ceil((Date.parse(`${LAUNCH_DATE}T00:00:00Z`) - realNow().getTime()) / DAY_MS);
    days = Math.max(0, untilLaunch);
  } else {
    days = Number(offset);
    if (!Number.isInteger(days)) throw new Error(`Invalid TEST_DAY_OFFSET: ${offset}`);
  }
  return {
    now: () => new Date(realNow().getTime() + days * DAY_MS),
    description: days ? `Test clock: ${days} day${days === 1 ? '' : 's'} ahead` : undefined,
  };
}
