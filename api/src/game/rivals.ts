import { headToHead, puzzleDate, today, type HeadToHead } from '@qualco-wordle/engine';
import { createHmac } from 'node:crypto';
import type { Principal } from '../lib/principal.js';
import { GameError, type GameDeps } from './service.js';
import type { RivalryRecord } from './store.js';

/** Most pending + active rivalries a player can have at once. */
export const MAX_OPEN_RIVALRIES = 10;

/**
 * An opaque handle for inviting a player, so user IDs are never sent to the
 * client. Derived from the user ID with the server's seed, so it can't be forged.
 */
export function playerHandle(seed: string, userId: string): string {
  return createHmac('sha256', seed).update(`player:${userId}`).digest('base64url').slice(0, 22);
}

const userInfo = (p: Principal) => ({ id: p.userId, email: p.userDetails, displayName: p.name });
const otherSide = (r: RivalryRecord, me: string) => (r.challengerId === me ? r.opponentId : r.challengerId);

export interface PlayerMatch {
  name: string;
  handle: string;
  /** Already your rival, or an invite is waiting (sent by you, or to you). */
  status: 'active' | 'invited' | 'invited_you' | null;
}

export async function searchPlayers(deps: GameDeps, user: Principal, q: string | null): Promise<PlayerMatch[]> {
  const query = (q ?? '').trim().toLowerCase();
  if (query.length < 2) return [];
  const [players, open] = await Promise.all([deps.store.players(), deps.store.openRivalries(user.userId)]);
  const statusOf = new Map(
    open.map((r) => [otherSide(r, user.userId), r.status === 'active' ? 'active' : r.challengerId === user.userId ? 'invited' : 'invited_you'] as const),
  );
  return players
    .filter((p) => p.id !== user.userId)
    .filter((p) => p.name.toLowerCase().includes(query) || p.email.toLowerCase().split('@')[0]!.includes(query))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 10)
    .map((p) => ({ name: p.name, handle: playerHandle(deps.seed, p.id), status: statusOf.get(p.id) ?? null }));
}

export async function inviteRival(deps: GameDeps, user: Principal, handle: unknown): Promise<{ id: number }> {
  if (typeof handle !== 'string' || !handle) throw new GameError(400, 'invalid_handle', 'Choose a player to challenge');
  await deps.store.touchUser(userInfo(user));
  const [players, open] = await Promise.all([deps.store.players(), deps.store.openRivalries(user.userId)]);
  const target = players.find((p) => playerHandle(deps.seed, p.id) === handle);
  if (!target) throw new GameError(404, 'player_not_found', 'That player could not be found');
  if (target.id === user.userId) throw new GameError(400, 'self', "You can't challenge yourself");

  const existing = open.find((r) => otherSide(r, user.userId) === target.id);
  if (existing?.status === 'active') throw new GameError(409, 'already_rivals', `You and ${target.name} are already rivals`);
  if (existing && existing.opponentId === user.userId) {
    throw new GameError(409, 'invited_you', `${target.name} has already challenged you. Accept it under Invites`);
  }
  if (existing) throw new GameError(409, 'already_invited', `You've already challenged ${target.name}`);
  if (open.length >= MAX_OPEN_RIVALRIES) {
    throw new GameError(409, 'too_many', `You can have up to ${MAX_OPEN_RIVALRIES} rivals and invites at once`);
  }
  if ((await deps.store.openRivalries(target.id)).length >= MAX_OPEN_RIVALRIES) {
    throw new GameError(409, 'too_many', `${target.name} already has the most rivals allowed`);
  }
  const r = await deps.store.createRivalry(user.userId, target.id);
  return { id: r.id };
}

export type RivalAction = 'accept' | 'decline' | 'cancel' | 'end';

export async function respondToRival(deps: GameDeps, user: Principal, id: number, action: string): Promise<{ status: string }> {
  const r = Number.isInteger(id) ? await deps.store.getRivalry(id) : null;
  // Someone else's rivalry looks the same as a missing one.
  if (!r || (r.challengerId !== user.userId && r.opponentId !== user.userId)) {
    throw new GameError(404, 'not_found', 'Rivalry not found');
  }
  const t = today(deps.now());
  const now = deps.now();
  const isOpponent = r.opponentId === user.userId;
  let ok: boolean;
  switch (action) {
    case 'accept':
      if (!isOpponent || r.status !== 'pending') throw new GameError(409, 'not_pending', 'This invite is no longer waiting for you');
      // Counts from today's puzzle (or the next one on a day off).
      ok = await deps.store.setRivalryStatus(id, 'pending', 'active', { now, startPuzzle: t.puzzleNumber ?? (t.latestPuzzleNumber ?? 0) + 1 });
      break;
    case 'decline':
      if (!isOpponent || r.status !== 'pending') throw new GameError(409, 'not_pending', 'This invite is no longer waiting for you');
      ok = await deps.store.setRivalryStatus(id, 'pending', 'declined', { now });
      break;
    case 'cancel':
      if (isOpponent || r.status !== 'pending') throw new GameError(409, 'not_pending', 'Only a waiting invite you sent can be cancelled');
      ok = await deps.store.setRivalryStatus(id, 'pending', 'cancelled', { now, endedBy: user.userId });
      break;
    case 'end':
      if (r.status !== 'active') throw new GameError(409, 'not_active', 'This rivalry is not active');
      ok = await deps.store.setRivalryStatus(id, 'active', 'ended', { now, endPuzzle: t.latestPuzzleNumber, endedBy: user.userId });
      break;
    default:
      throw new GameError(400, 'invalid_action', 'action must be accept, decline, cancel or end');
  }
  if (!ok) throw new GameError(409, 'conflict', 'This rivalry changed at the same time. Refresh and try again');
  return { status: { accept: 'active', decline: 'declined', cancel: 'cancelled', end: 'ended' }[action as RivalAction] };
}

export interface RivalView {
  id: number;
  name: string;
  /** Date of the first puzzle that counts. */
  since: string;
  record: HeadToHead;
  /** Today's puzzle counts once you've both finished it. */
  todayPending: boolean;
}

export interface RivalsView {
  rivals: RivalView[];
  incoming: { id: number; name: string; createdAt: string }[];
  outgoing: { id: number; name: string; createdAt: string }[];
}

export async function listRivals(deps: GameDeps, user: Principal): Promise<RivalsView> {
  const [open, players] = await Promise.all([deps.store.openRivalries(user.userId), deps.store.players()]);
  const names = new Map(players.map((p) => [p.id, p.name]));
  const nameOf = (r: RivalryRecord) => names.get(otherSide(r, user.userId)) ?? 'Player';
  const t = today(deps.now());
  const latest = t.latestPuzzleNumber ?? 0;

  const active = open.filter((r) => r.status === 'active');
  const from = Math.min(...active.map((r) => r.startPuzzle ?? latest + 1));
  const games =
    active.length && from <= latest
      ? await deps.store.gamesForUsers([user.userId, ...active.map((r) => otherSide(r, user.userId))], from, latest)
      : [];
  const gamesOf = (id: string) => games.filter((g) => g.userId === id);

  const rivals = active.map((r): RivalView => {
    const start = r.startPuzzle ?? latest + 1;
    const them = otherSide(r, user.userId);
    const myGames = gamesOf(user.userId);
    const theirGames = gamesOf(them);
    const n = t.puzzleNumber;
    return {
      id: r.id,
      name: nameOf(r),
      since: puzzleDate(Math.max(1, start)),
      record: headToHead(myGames, theirGames, start, latest, n),
      todayPending: n != null && n >= start && !(myGames.some((g) => g.puzzleNumber === n) && theirGames.some((g) => g.puzzleNumber === n)),
    };
  });

  const pending = open.filter((r) => r.status === 'pending');
  const invite = (r: RivalryRecord) => ({ id: r.id, name: nameOf(r), createdAt: r.createdAt.toISOString() });
  return {
    rivals: rivals.sort((a, b) => a.name.localeCompare(b.name)),
    incoming: pending.filter((r) => r.opponentId === user.userId).map(invite),
    outgoing: pending.filter((r) => r.challengerId === user.userId).map(invite),
  };
}
