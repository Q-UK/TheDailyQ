import { describe, expect, it } from 'vitest';
import { ALLOWED_GUESSES } from '../words/allowed';
import { ANSWERS } from '../words/answers';
import { answerFor } from '../lib/answer';
import type { Principal } from '../lib/principal';
import { MemoryStore } from './memoryStore';
import { GameError, getLeaderboard, getRecap, getStats, getToday, submitGuess, type GameDeps } from './service';

const alice: Principal = { userId: 'alice', userDetails: 'alice@qualco.co.uk', name: 'Alice', roles: ['authenticated'] };
const bob: Principal = { userId: 'bob', userDetails: 'bob@qualco.co.uk', name: 'Bob', roles: ['authenticated'] };

const LAUNCH_MORNING = new Date('2026-12-14T09:00:00Z');

function setup(now = LAUNCH_MORNING, answer: string | null = 'crane') {
  const store = new MemoryStore();
  if (answer) store.overrides.set('2026-12-14', answer);
  const clock = { now };
  const deps: GameDeps = {
    store,
    seed: 'test-seed',
    answers: ANSWERS,
    allowedGuesses: new Set(ALLOWED_GUESSES),
    now: () => clock.now,
  };
  return { store, deps, clock };
}

const rejects = async (p: Promise<unknown>, status: number, code: string) => {
  const e = await p.then(() => null, (err: unknown) => err);
  expect(e).toBeInstanceOf(GameError);
  expect(e).toMatchObject({ status, code });
};

describe('today', () => {
  it('has no puzzle before launch', async () => {
    const { deps } = setup(new Date('2026-12-11T12:00:00Z'));
    expect(await getToday(deps, alice)).toMatchObject({ puzzleNumber: null, nextPuzzleDate: '2026-12-14', game: null });
    await rejects(submitGuess(deps, alice, { guess: 'crane' }), 409, 'no_puzzle_today');
  });

  it('shows puzzle #1 on launch day with no game yet', async () => {
    const { deps } = setup();
    expect(await getToday(deps, alice)).toEqual({ date: '2026-12-14', puzzleNumber: 1, nextPuzzleDate: '2026-12-15', game: null });
  });

  it('rolls over at midnight London time', async () => {
    const { deps, clock } = setup(new Date('2026-12-14T23:59:00Z'));
    expect((await getToday(deps, alice)).puzzleNumber).toBe(1);
    clock.now = new Date('2026-12-15T00:00:00Z');
    expect((await getToday(deps, alice)).puzzleNumber).toBe(2);
  });
});

describe('guessing', () => {
  it('validates the guess', async () => {
    const { deps } = setup();
    await rejects(submitGuess(deps, alice, { guess: 'cran' }), 400, 'invalid_guess');
    await rejects(submitGuess(deps, alice, { guess: 12345 }), 400, 'invalid_guess');
    await rejects(submitGuess(deps, alice, { guess: 'qqqqq' }), 422, 'not_a_word');
  });

  it('scores a guess without revealing the answer', async () => {
    const { deps } = setup();
    const r = await submitGuess(deps, alice, { guess: 'nacre' });
    expect(r).toEqual({ colours: ['present', 'present', 'present', 'present', 'correct'], status: 'playing', guessCount: 1 });
    expect(r).not.toHaveProperty('answer');

    const t = await getToday(deps, alice);
    expect(t.game).toEqual({ status: 'playing', hardMode: false, guesses: [{ word: 'nacre', colours: r.colours }] });
    expect(JSON.stringify(t)).not.toContain('crane');
  });

  it('accepts mixed case and whitespace', async () => {
    const { deps } = setup();
    expect((await submitGuess(deps, alice, { guess: ' CRANE ' })).status).toBe('won');
  });

  it('reveals the answer on a win and locks the game', async () => {
    const { deps } = setup();
    await submitGuess(deps, alice, { guess: 'slate' });
    const r = await submitGuess(deps, alice, { guess: 'crane' });
    expect(r).toMatchObject({ status: 'won', guessCount: 2, answer: 'crane' });
    await rejects(submitGuess(deps, alice, { guess: 'slate' }), 409, 'game_over');
    expect((await getToday(deps, alice)).game).toMatchObject({ status: 'won', answer: 'crane' });
  });

  it('reveals the answer after six wrong guesses', async () => {
    const { deps } = setup();
    for (const g of ['slate', 'moist', 'pudgy', 'blimp', 'fjord']) {
      expect(await submitGuess(deps, alice, { guess: g })).not.toHaveProperty('answer');
    }
    const r = await submitGuess(deps, alice, { guess: 'vouch' });
    expect(r).toMatchObject({ status: 'lost', guessCount: 6, answer: 'crane' });
    await rejects(submitGuess(deps, alice, { guess: 'crane' }), 409, 'game_over');
  });

  it('keeps each user’s game separate', async () => {
    const { deps } = setup();
    await submitGuess(deps, alice, { guess: 'crane' });
    expect((await getToday(deps, bob)).game).toBeNull();
    expect((await submitGuess(deps, bob, { guess: 'slate' })).status).toBe('playing');
  });
});

describe('hard mode', () => {
  it('is chosen with the first guess and enforced after', async () => {
    const { deps } = setup();
    await submitGuess(deps, alice, { guess: 'crate', hardMode: true }); // c r a _ e green
    await rejects(submitGuess(deps, alice, { guess: 'slate' }), 422, 'hard_mode');
    expect((await submitGuess(deps, alice, { guess: 'crane' })).status).toBe('won');
  });

  it("can't be switched on mid-game", async () => {
    const { deps } = setup();
    await submitGuess(deps, alice, { guess: 'crate' });
    expect((await submitGuess(deps, alice, { guess: 'slate', hardMode: true })).status).toBe('playing');
  });
});

describe('answers', () => {
  it('uses the seeded order when there is no override, and stores it', async () => {
    const { deps, store } = setup(LAUNCH_MORNING, null);
    const expected = answerFor(1, 'test-seed', ANSWERS);
    const r = await submitGuess(deps, alice, { guess: expected });
    expect(r.status).toBe('won');
    expect(store.puzzles.get(1)).toEqual({ date: '2026-12-14', answer: expected });
  });

  it('keeps the stored answer even if an override is added later', async () => {
    const { deps, store } = setup();
    await submitGuess(deps, alice, { guess: 'slate' });
    store.overrides.set('2026-12-14', 'pride');
    expect((await submitGuess(deps, bob, { guess: 'crane' })).status).toBe('won');
  });
});

describe('answerFor', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    const a = [1, 2, 3, 4, 5].map((n) => answerFor(n, 'seed-a', ANSWERS));
    expect([1, 2, 3, 4, 5].map((n) => answerFor(n, 'seed-a', ANSWERS))).toEqual(a);
    expect([1, 2, 3, 4, 5].map((n) => answerFor(n, 'seed-b', ANSWERS))).not.toEqual(a);
  });

  it('uses every answer once before repeating', () => {
    const cycle = ANSWERS.map((_, i) => answerFor(i + 1, 'seed-a', ANSWERS));
    expect(new Set(cycle).size).toBe(ANSWERS.length);
    expect(answerFor(ANSWERS.length + 1, 'seed-a', ANSWERS)).toBe(cycle[0]);
  });

  it('refuses to run without a seed', () => {
    expect(() => answerFor(1, '', ANSWERS)).toThrow(/DAILY_SEED/);
  });
});

describe('stats', () => {
  it('counts a finished game and the play streak', async () => {
    const { deps, clock, store } = setup();
    await submitGuess(deps, alice, { guess: 'crane' });
    expect(await getStats(deps, alice)).toMatchObject({ played: 1, wins: 1, currentPlay: 1, currentWin: 1, totalPoints: 6 });

    // Next day, not played yet: streak still alive
    clock.now = new Date('2026-12-15T09:00:00Z');
    store.overrides.set('2026-12-15', 'pride');
    expect(await getStats(deps, alice)).toMatchObject({ currentPlay: 1 });
    await submitGuess(deps, alice, { guess: 'slate' });
    expect(await getStats(deps, alice)).toMatchObject({ currentPlay: 1, played: 1 }); // unfinished game doesn't count yet
  });
});

describe('leaderboard', () => {
  const carol: Principal = { userId: 'carol', userDetails: 'carol.smith@qualco.co.uk', name: null, roles: ['authenticated'] };

  async function play(deps: GameDeps, user: Principal, words: string[]) {
    await getToday(deps, user);
    for (const w of words) await submitGuess(deps, user, { guess: w });
  }

  it('ranks finished games by points and hides other players’ IDs', async () => {
    const { deps } = setup();
    await play(deps, alice, ['slate', 'crane']); // 5
    await play(deps, bob, ['crane']); // 6
    await play(deps, carol, ['slate']); // still playing: not on the board

    const board = await getLeaderboard(deps, alice, { range: 'day', scope: null });
    expect(board).toMatchObject({ range: 'day', scope: 'company', from: '2026-12-14', to: '2026-12-14', players: 2 });
    expect(board.entries).toEqual([
      { rank: 1, name: 'Bob', points: 6, played: 1, won: 1, averageGuesses: 1, me: false },
      { rank: 2, name: 'Alice', points: 5, played: 1, won: 1, averageGuesses: 2, me: true },
    ]);
    expect(board.me).toEqual(board.entries[1]);
    expect(JSON.stringify(board)).not.toMatch(/bob@|"userId"/);
  });

  it('counts losses as played, and names fall back to the email', async () => {
    const { deps } = setup();
    await play(deps, carol, ['slate', 'slate', 'slate', 'slate', 'slate', 'slate']);
    const board = await getLeaderboard(deps, alice, { range: 'all', scope: 'company' });
    expect(board.entries).toEqual([{ rank: 1, name: 'Carol Smith', points: 0, played: 1, won: 0, averageGuesses: null, me: false }]);
    expect(board.me).toBeNull();
  });

  it('week and month include earlier days; day shows only today', async () => {
    const { deps, store, clock } = setup();
    store.overrides.set('2026-12-15', 'crane');
    await play(deps, alice, ['crane']); // Mon: 6
    clock.now = new Date('2026-12-15T09:00:00Z');
    await play(deps, alice, ['slate', 'crane']); // Tue: 5
    expect((await getLeaderboard(deps, alice, { range: 'day', scope: null })).me?.points).toBe(5);
    expect((await getLeaderboard(deps, alice, { range: 'week', scope: null })).me).toMatchObject({ points: 11, played: 2 });
    expect((await getLeaderboard(deps, alice, { range: 'month', scope: null })).from).toBe('2026-12-14');
  });

  it('leaves hidden players off, even their own board', async () => {
    const { deps, store } = setup();
    await play(deps, alice, ['slate', 'crane']);
    await play(deps, bob, ['crane']);
    store.hidden.add('bob');
    const board = await getLeaderboard(deps, bob, { range: 'day', scope: null });
    expect(board).toMatchObject({ players: 1, entries: [{ name: 'Alice' }], me: null });
  });

  it('is empty before launch', async () => {
    const { deps } = setup(new Date('2026-12-11T12:00:00Z'));
    expect(await getLeaderboard(deps, alice, { range: 'all', scope: null })).toMatchObject({ from: null, players: 0, entries: [] });
  });

  it('rejects unknown ranges and department scope (for now)', async () => {
    const { deps } = setup();
    await rejects(getLeaderboard(deps, alice, { range: 'year', scope: null }), 400, 'invalid_range');
    await rejects(getLeaderboard(deps, alice, { range: 'day', scope: 'department' }), 400, 'not_available');
    await rejects(getLeaderboard(deps, alice, { range: 'day', scope: 'everyone' }), 400, 'invalid_scope');
  });
});

describe('day recap', () => {
  const carol: Principal = { userId: 'carol', userDetails: 'carol.smith@qualco.co.uk', name: null, roles: ['authenticated'] };
  async function play(deps: GameDeps, user: Principal, words: string[]) {
    await getToday(deps, user);
    for (const w of words) await submitGuess(deps, user, { guess: w });
  }

  it('is only available after you finish, and has counts but no names or answer', async () => {
    const { deps } = setup();
    await play(deps, carol, ['crane']);
    await getToday(deps, alice);
    await expect(getRecap(deps, alice)).rejects.toMatchObject({ code: 'not_finished' });
    await play(deps, alice, ['slate', 'crane']);
    const r = await getRecap(deps, alice);
    expect(r).toMatchObject({ finished: 2, solved: 2, averageGuesses: 1.5, beatPercent: 0, sameResult: 0 });
    expect(JSON.stringify(r)).not.toMatch(/crane|carol/i);
  });

  it('leaves hidden players out of everyone else’s counts, but still shows them their own', async () => {
    const { deps, store } = setup();
    store.hidden.add('carol');
    await play(deps, carol, ['crane']);
    await play(deps, alice, ['slate', 'crane']);
    expect(await getRecap(deps, alice)).toMatchObject({ finished: 1, solved: 1 });
    expect(await getRecap(deps, carol)).toMatchObject({ finished: 2, solved: 2 });
  });
});
