import { createHmac } from 'node:crypto';

const orders = new Map<string, readonly string[]>();

/**
 * The answer list in a fixed, secret order: words sorted by HMAC-SHA256(seed, word).
 * Without the seed the order can't be predicted, even though the list is public.
 */
function secretOrder(answers: readonly string[], seed: string): readonly string[] {
  const key = `${seed}\u0000${answers.length}`;
  let order = orders.get(key);
  if (!order) {
    const keyed = answers.map((w) => [createHmac('sha256', seed).update(w).digest('hex'), w] as const);
    order = keyed.sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, w]) => w);
    orders.set(key, order);
  }
  return order;
}

export function answerFor(puzzleNumber: number, seed: string, answers: readonly string[]): string {
  if (!seed) throw new Error('DAILY_SEED is not set');
  const order = secretOrder(answers, seed);
  return order[(puzzleNumber - 1) % order.length]!;
}
