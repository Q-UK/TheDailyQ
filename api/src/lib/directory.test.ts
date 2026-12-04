import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALLOWED_GUESSES } from '../words/allowed';
import { ANSWERS } from '../words/answers';
import { MemoryStore } from '../game/memoryStore';
import { getMe, refreshNames, resetDirectoryCache, type GameDeps } from '../game/service';
import { nameFromEmail, playerName } from '../game/store';
import { graphDirectory, type Directory } from './directory';
import type { Principal } from './principal';

const OID = '11111111-2222-3333-4444-555555555555';
const OTHER = '66666666-7777-8888-9999-000000000000';
const env = { AAD_CLIENT_ID: 'app', AAD_CLIENT_SECRET: 's', AAD_TENANT_ID: 'tenant' };

describe('graphDirectory', () => {
  it('needs the sign-in app settings', () => {
    expect(graphDirectory({})).toBeUndefined();
  });

  it('looks names up by object ID, ignoring anything that is not a GUID', async () => {
    const urls: string[] = [];
    const f = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      urls.push(u);
      if (u.includes('/oauth2/')) return Response.json({ access_token: 't', expires_in: 3600 });
      return Response.json({ value: [{ id: OID, displayName: 'Jo Bloggs' }, { id: OTHER, displayName: 'x@qualco.co.uk' }] });
    }) as unknown as typeof fetch;
    const names = await graphDirectory(env, f)!.displayNames([OID, OTHER, "x') or true or ('"]);
    expect(names).toEqual(new Map([[OID, 'Jo Bloggs']]));
    expect(decodeURIComponent(urls[1]!)).toContain(`id in ('${OID}','${OTHER}')`);
    expect(urls[1]).not.toContain('or true');
  });
});

describe('names', () => {
  const user = (name: string | null): Principal => ({ userId: OID, userDetails: 'james.fraser@qualco.co.uk', name, roles: ['authenticated'] });
  let store: MemoryStore;
  let directory: Directory & { displayNames: ReturnType<typeof vi.fn> };
  let deps: GameDeps;

  beforeEach(() => {
    resetDirectoryCache();
    store = new MemoryStore();
    directory = { displayNames: vi.fn(async () => new Map([[OID, 'James Fraser (Directory)']])) };
    deps = { store, seed: 's', answers: ANSWERS, allowedGuesses: new Set(ALLOWED_GUESSES), now: () => new Date('2026-12-14T12:00:00Z'), directory };
  });

  it('guesses a readable name from the email as a last resort', () => {
    expect(nameFromEmail('james.fraser@qualco.co.uk')).toBe('James Fraser');
    expect(playerName({ email: 'jfraser@qualco.co.uk', displayName: null })).toBe('Jfraser');
    expect(playerName({ email: 'jfraser@qualco.co.uk', displayName: 'jfraser@qualco.co.uk' })).toBe('Jfraser');
    expect(playerName({ email: 'jfraser@Qualco.co.uk', displayName: 'jfraser' })).toBe('Jfraser');
  });

  it('replaces a stored username with the directory name', async () => {
    await store.touchUser({ id: OID, email: 'james.fraser@qualco.co.uk', displayName: 'james.fraser' });
    expect((await getMe(deps, user(null))).name).toBe('James Fraser (Directory)');
  });

  it('uses the token name when there is one, without asking the directory', async () => {
    expect((await getMe(deps, user('James Fraser'))).name).toBe('James Fraser');
    expect(directory.displayNames).not.toHaveBeenCalled();
  });

  it('asks the directory when the token has no name, at most once a day', async () => {
    expect((await getMe(deps, user(null))).name).toBe('James Fraser (Directory)');
    await getMe(deps, user(null));
    expect(directory.displayNames).toHaveBeenCalledTimes(1);
  });

  it('keeps the stored name when the directory fails', async () => {
    await getMe(deps, user('James Fraser'));
    directory.displayNames.mockRejectedValue(new Error('403'));
    expect((await getMe(deps, user(null))).name).toBe('James Fraser');
  });

  it('fills in players saved without a name', async () => {
    await store.touchUser({ id: OID, email: 'james.fraser@qualco.co.uk', displayName: null });
    await store.touchUser({ id: 'named', email: 'a@qualco.co.uk', displayName: 'Ann Lee' });
    await store.touchUser({ id: 'username', email: 'bob@qualco.co.uk', displayName: 'bob' }); // a username isn't a name
    expect(await refreshNames(deps)).toEqual({ unnamed: 2, updated: 1 });
    expect(await store.userName(OID)).toBe('James Fraser (Directory)');
  });
});
