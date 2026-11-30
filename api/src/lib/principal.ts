import type { HttpRequest } from '@azure/functions';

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
    name: claim(['name']),
    roles,
  };
}
