export interface ClientPrincipal {
  identityProvider: string;
  userId: string;
  userDetails: string;
  userRoles: string[];
}

/** Reads the signed-in user from SWA's built-in auth endpoint. */
export async function getClientPrincipal(): Promise<ClientPrincipal | null> {
  const res = await fetch('/.auth/me');
  if (!res.ok) return null;
  const body = (await res.json()) as { clientPrincipal: ClientPrincipal | null };
  return body.clientPrincipal;
}

export const loginUrl = '/.auth/login/aad';
export const logoutUrl = '/.auth/logout';
