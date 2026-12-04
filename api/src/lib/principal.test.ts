import { describe, expect, it } from 'vitest';
import { getPrincipal } from './principal.js';

const encode = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64');
const req = (value?: string) => ({
  headers: new Headers(value ? { 'x-ms-client-principal': value } : {}),
});

describe('getPrincipal', () => {
  it('returns null without the header', () => {
    expect(getPrincipal(req())).toBeNull();
  });

  it('returns null for garbage', () => {
    expect(getPrincipal(req('not-base64-json'))).toBeNull();
  });

  it('returns null for anonymous users', () => {
    expect(getPrincipal(req(encode({ userId: 'x', userRoles: ['anonymous'] })))).toBeNull();
  });

  it('prefers the Entra object ID over the SWA user ID', () => {
    const p = getPrincipal(
      req(
        encode({
          userId: 'swa-id',
          userDetails: 'jo@qualco.co.uk',
          userRoles: ['anonymous', 'authenticated'],
          claims: [
            { typ: 'http://schemas.microsoft.com/identity/claims/objectidentifier', val: 'oid-123' },
            { typ: 'name', val: 'Jo Bloggs' },
          ],
        }),
      ),
    );
    expect(p).toEqual({
      userId: 'oid-123',
      userDetails: 'jo@qualco.co.uk',
      name: 'Jo Bloggs',
      roles: ['anonymous', 'authenticated'],
    });
  });

  it('falls back to the SWA user ID when there are no claims', () => {
    const p = getPrincipal(req(encode({ userId: 'swa-id', userRoles: ['authenticated'] })));
    expect(p?.userId).toBe('swa-id');
  });

  const withClaims = (claims: { typ: string; val: string }[]) =>
    getPrincipal(req(encode({ userId: 'x', userDetails: 'jo@qualco.co.uk', userRoles: ['authenticated'], claims })));

  it('reads the name from the long-form claim, or given and family names', () => {
    expect(withClaims([{ typ: 'http://schemas.microsoft.com/identity/claims/displayname', val: 'Jo Bloggs' }])?.name).toBe('Jo Bloggs');
    expect(
      withClaims([
        { typ: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname', val: 'Jo' },
        { typ: 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname', val: 'Bloggs' },
      ])?.name,
    ).toBe('Jo Bloggs');
  });

  it('skips a bare username in the name claim and uses given and family names instead', () => {
    expect(
      withClaims([
        { typ: 'name', val: 'JO' },
        { typ: 'given_name', val: 'Jo' },
        { typ: 'family_name', val: 'Bloggs' },
      ])?.name,
    ).toBe('Jo Bloggs');
    expect(withClaims([{ typ: 'name', val: 'jo' }])?.name).toBeNull();
  });

  it('never uses an email or UPN as the name', () => {
    expect(withClaims([{ typ: 'name', val: 'jo@qualco.co.uk' }])?.name).toBeNull();
    expect(withClaims([])?.name).toBeNull();
  });
});
