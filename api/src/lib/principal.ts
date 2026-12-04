import type { HttpRequest } from '@azure/functions';
import { isRealName } from './names.js';

export interface Principal {
  /** Stable user key. Entra object ID (oid) when present, else SWA's userId. */
  userId: string;
  /** Usually the UPN / email. */
  userDetails: string;
  /** Display name from the token, if supplied. */
  name: string | null;
  roles: string[];
}

interface RawPrincipal {
  identityProvider?: string;
  userId?: string;
  userDetails?: string;
  userRoles?: string[];
  claims?: { typ: string; val: string }[];
}

const OID_CLAIMS = ['http://schemas.microsoft.com/identity/claims/objectidentifier', 'oid'];
const NAME_CLAIMS = ['name', 'http://schemas.microsoft.com/identity/claims/displayname'];
const GIVEN_CLAIMS = ['given_name', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname'];
const FAMILY_CLAIMS = ['family_name', 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname'];


/**
 * Reads the user from the SWA `x-ms-client-principal` header.
 * SWA strips this header from incoming requests and sets it itself, so it is
 * the only trusted source of identity. Never read identity from the body.
 */
export function getPrincipal(req: Pick<HttpRequest, 'headers'>): Principal | null {
  const header = req.headers.get('x-ms-client-principal');
  if (!header) return null;

  let raw: RawPrincipal;
  try {
    raw = JSON.parse(Buffer.from(header, 'base64').toString('utf8')) as RawPrincipal;
  } catch {
    return null;
  }

  const roles = raw.userRoles ?? [];
  if (!roles.includes('authenticated')) return null;

  const claim = (types: string[]) => raw.claims?.find((c) => types.includes(c.typ))?.val ?? null;
  const userId = claim(OID_CLAIMS) ?? raw.userId;
  if (!userId) return null;

  return {
    userId,
    userDetails: raw.userDetails ?? '',
    // The first candidate that is a real name (not the email or bare username).
    name:
      [claim(NAME_CLAIMS), [claim(GIVEN_CLAIMS), claim(FAMILY_CLAIMS)].filter(Boolean).join(' ')]
        .map((n) => n?.trim())
        .find((n): n is string => isRealName(n, raw.userDetails ?? '')) ?? null,
    roles,
  };
}
