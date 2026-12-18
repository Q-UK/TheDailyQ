import { describe, expect, it } from 'vitest';
import { ALLOWED_GUESSES } from '../words/allowed';
import { ANSWERS } from '../words/answers';
import type { Principal } from '../lib/principal';
import { MemoryStore } from './memoryStore';
import { inviteRival, listRivals, MAX_OPEN_RIVALRIES, playerHandle, respondToRival, searchPlayers } from './rivals';
import { GameError, getToday, submitGuess, type GameDeps } from './service';

const user = (id: string, name: string): Principal => ({ userId: id, userDetails: `${id}@qualco.co.uk`, name, roles: ['authenticated'] });
const ann = user('ann', 'Ann Lee');
const bob = user('bob', 'Bob Smith');
const cat = user('cat', 'Cat Jones');

function setup(now = '2026-12-14T09:00:00Z') {
  const store = new MemoryStore();
  const clock = { now: new Date(now) };
  const deps: GameDeps = { store, seed: 'test-seed', answers: ANSWERS, allowedGuesses: new Set(ALLOWED_GUESSES), now: () => clock.now };
  return { store, deps, clock };
}
const rejects = async (p: Promise<unknown>, code: string) => {
  const e = await p.then(() => null, (err: unknown) => err);
  expect(e).toBeInstanceOf(GameError);
  expect(e).toMatchObject({ code });
};
async function signIn(deps: GameDeps, ...users: Principal[]) {
  for (const u of users) await getToday(deps, u);
}
async function play(deps: GameDeps, u: Principal, words: string[]) {
  for (const w of words) await submitGuess(deps, u, { guess: w });
}
const handle = (u: Principal) => playerHandle('test-seed', u.userId);

describe('finding players', () => {
  it('searches by name or email, never returns IDs or yourself', async () => {
    const { deps } = setup();
    await signIn(deps, ann, bob, cat);
    const found = await searchPlayers(deps, ann, 'smi');
    expect(found).toEqual([{ name: 'Bob Smith', handle: handle(bob), status: null }]);
    expect(await searchPlayers(deps, ann, 'ann')).toEqual([]);
    expect(await searchPlayers(deps, ann, 'b')).toEqual([]); // at least 2 characters
    expect(JSON.stringify(await searchPlayers(deps, ann, 'o'))).not.toContain('"bob"');
  });

  it('never finds or invites hidden players', async () => {
    const { deps, store } = setup();
    await signIn(deps, ann, bob);
    store.hidden.add('bob');
    expect(await searchPlayers(deps, ann, 'bob')).toEqual([]);
    await rejects(inviteRival(deps, ann, handle(bob)), 'player_not_found');
  });
});

describe('invites', () => {
  it('needs the other player to accept; then both see an active rivalry', async () => {
    const { deps } = setup();
    await signIn(deps, ann, bob);
    const { id } = await inviteRival(deps, ann, handle(bob));
    expect(await listRivals(deps, ann)).toMatchObject({ rivals: [], outgoing: [{ id, name: 'Bob Smith' }], incoming: [] });
    expect(await listRivals(deps, bob)).toMatchObject({ rivals: [], incoming: [{ id, name: 'Ann Lee' }] });
    expect(await searchPlayers(deps, ann, 'bob')).toMatchObject([{ status: 'invited' }]);
    expect(await searchPlayers(deps, bob, 'ann')).toMatchObject([{ status: 'invited_you' }]);

    await rejects(respondToRival(deps, ann, id, 'accept'), 'not_pending'); // the inviter can't accept
    await respondToRival(deps, bob, id, 'accept');
    expect((await listRivals(deps, ann)).rivals).toMatchObject([{ id, name: 'Bob Smith', since: '2026-12-14' }]);
    expect((await listRivals(deps, bob)).rivals).toMatchObject([{ id, name: 'Ann Lee' }]);
  });

  it('can be declined or cancelled', async () => {
    const { deps } = setup();
    await signIn(deps, ann, bob, cat);
    const a = await inviteRival(deps, ann, handle(bob));
    await respondToRival(deps, bob, a.id, 'decline');
    const b = await inviteRival(deps, ann, handle(cat));
    await rejects(respondToRival(deps, cat, b.id, 'cancel'), 'not_pending');
    await respondToRival(deps, ann, b.id, 'cancel');
    expect(await listRivals(deps, ann)).toEqual({ rivals: [], incoming: [], outgoing: [] });
    // After a decline, a new invite is allowed.
    await inviteRival(deps, ann, handle(bob));
  });

  it('rejects duplicates, yourself, strangers and unknown players', async () => {
    const { deps } = setup();
    await signIn(deps, ann, bob, cat);
    const { id } = await inviteRival(deps, ann, handle(bob));
    await rejects(inviteRival(deps, ann, handle(bob)), 'already_invited');
    await rejects(inviteRival(deps, bob, handle(ann)), 'invited_you');
    await rejects(inviteRival(deps, ann, handle(ann)), 'self');
    await rejects(inviteRival(deps, ann, 'nope'), 'player_not_found');
    await rejects(respondToRival(deps, cat, id, 'accept'), 'not_found'); // not part of it
    await respondToRival(deps, bob, id, 'accept');
    await rejects(inviteRival(deps, ann, handle(bob)), 'already_rivals');
  });

  it('limits open rivalries', async () => {
    const { deps } = setup();
    const others = Array.from({ length: MAX_OPEN_RIVALRIES + 1 }, (_, i) => user(`p${i}`, `Player ${i}`));
    await signIn(deps, ann, ...others);
    for (const o of others.slice(0, MAX_OPEN_RIVALRIES)) await inviteRival(deps, ann, handle(o));
    await rejects(inviteRival(deps, ann, handle(others.at(-1)!)), 'too_many');
  });
});

describe('head-to-head', () => {
  it('scores each puzzle day; today counts once both have finished', async () => {
    const { deps, store, clock } = setup();
    store.overrides.set('2026-12-14', 'crane');
    store.overrides.set('2026-12-15', 'slate');
    await signIn(deps, ann, bob);
    const { id } = await inviteRival(deps, ann, handle(bob));
    await respondToRival(deps, bob, id, 'accept');

    await play(deps, ann, ['slate', 'crane']); // 5
    expect((await listRivals(deps, ann)).rivals[0]).toMatchObject({ todayPending: true, record: { won: 0, lost: 0, drawn: 0 } });
    await play(deps, bob, ['crane']); // 6
    expect((await listRivals(deps, ann)).rivals[0]).toMatchObject({ todayPending: false, record: { won: 0, lost: 1, myPoints: 5, theirPoints: 6 } });

    clock.now = new Date('2026-12-15T09:00:00Z');
    await signIn(deps, ann);
    await play(deps, ann, ['slate']); // 6; Bob doesn't play
    clock.now = new Date('2026-12-16T09:00:00Z');
    const r = (await listRivals(deps, bob)).rivals[0]!;
    expect(r.record).toMatchObject({ won: 1, lost: 1, drawn: 0, myPoints: 6, theirPoints: 11 });
    expect(r.record.recent.map((d) => d.result)).toEqual(['lost', 'won']);
  });

  it('accepted on a day off, it starts with the next puzzle', async () => {
    const { deps } = setup('2026-12-19T10:00:00Z'); // Saturday; last puzzle was #5
    await signIn(deps, ann, bob);
    const { id } = await inviteRival(deps, ann, handle(bob));
    await respondToRival(deps, bob, id, 'accept');
    expect((await listRivals(deps, ann)).rivals[0]).toMatchObject({ since: '2026-12-21', todayPending: false, record: { won: 0 } });
  });

  it('either player can end it', async () => {
    const { deps } = setup();
    await signIn(deps, ann, bob);
    const { id } = await inviteRival(deps, ann, handle(bob));
    await respondToRival(deps, bob, id, 'accept');
    await respondToRival(deps, ann, id, 'end');
    expect((await listRivals(deps, bob)).rivals).toEqual([]);
    await rejects(respondToRival(deps, bob, id, 'end'), 'not_active');
    await rejects(respondToRival(deps, bob, id, 'dance'), 'invalid_action');
  });
});
