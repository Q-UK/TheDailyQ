import { ALLOWED_GUESSES } from '../words/allowed.js';
import { ANSWERS } from '../words/answers.js';
import { prisma } from '../lib/db.js';
import { PrismaStore } from './prismaStore.js';
import type { GameDeps } from './service.js';

const allowedGuesses = new Set(ALLOWED_GUESSES);
let deps: GameDeps | undefined;

/** Production wiring, built on first request so config errors surface as 500s with a log line. */
export function gameDeps(): GameDeps {
  if (!deps) {
    const seed = process.env.DAILY_SEED;
    if (!seed) throw new Error('DAILY_SEED is not set');
    deps = { store: new PrismaStore(prisma()), seed, answers: ANSWERS, allowedGuesses, now: () => new Date() };
  }
  return deps;
}
