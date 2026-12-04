import { ALLOWED_GUESSES } from '../words/allowed.js';
import { ANSWERS } from '../words/answers.js';
import { prisma } from '../lib/db.js';
import { graphDirectory } from '../lib/directory.js';
import { makeClock } from './clock.js';
import { MemoryStore } from './memoryStore.js';
import { PrismaStore } from './prismaStore.js';
import type { GameDeps } from './service.js';

const allowedGuesses = new Set(ALLOWED_GUESSES);
let deps: GameDeps | undefined;

/**
 * Production wiring, built on first request so config errors surface as 500s
 * with a log line. GAME_STORE=memory (local dev and e2e only) keeps games in
 * memory so no database is needed; it is refused when DATABASE_URL is prod.
 */
export function gameDeps(): GameDeps {
  if (!deps) {
    const env = process.env;
    const seed = env.DAILY_SEED;
    if (!seed) throw new Error('DAILY_SEED is not set');
    const clock = makeClock(env);
    let store;
    if (env.GAME_STORE === 'memory') {
      if (env.DATABASE_URL?.includes('wordle-prod')) throw new Error('GAME_STORE=memory is not allowed in production');
      store = new MemoryStore();
    } else {
      store = new PrismaStore(prisma());
    }
    deps = { store, seed, answers: ANSWERS, allowedGuesses, now: clock.now, clockNote: clock.description, directory: graphDirectory(env) };
  }
  return deps;
}
