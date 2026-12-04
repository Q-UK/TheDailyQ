/**
 * Looks up people's display names in Entra (Microsoft Graph), for when the
 * sign-in token doesn't carry a name. Uses the sign-in app's own credentials
 * (AAD_CLIENT_ID / AAD_CLIENT_SECRET) with the User.Read.All application
 * permission, granted by hand in Entra.
 */
export interface Directory {
  /** Display names by Entra object ID. IDs Graph doesn't know are left out. */
  displayNames(ids: string[]): Promise<Map<string, string>>;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Graph allows up to 15 values in an `in` filter. */
const CHUNK = 15;

export function graphDirectory(env: Record<string, string | undefined> = process.env, f: typeof fetch = globalThis.fetch): Directory | undefined {
  const { AAD_CLIENT_ID: clientId, AAD_CLIENT_SECRET: secret, AAD_TENANT_ID: tenant } = env;
  if (!clientId || !secret || !tenant) return undefined;

  let cached: { token: string; expires: number } | undefined;
  const token = async () => {
    if (cached && cached.expires > Date.now() + 60_000) return cached.token;
    const res = await f(`https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: secret, scope: 'https://graph.microsoft.com/.default' }),
    });
    if (!res.ok) throw new Error(`Graph token request failed: ${res.status}`);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    cached = { token: body.access_token, expires: Date.now() + body.expires_in * 1000 };
    return body.access_token;
  };

  return {
    async displayNames(ids) {
      const out = new Map<string, string>();
      // Only object IDs go into the filter, so nothing else can be injected into it.
      const valid = [...new Set(ids)].filter((id) => GUID.test(id));
      for (let i = 0; i < valid.length; i += CHUNK) {
        const list = valid
          .slice(i, i + CHUNK)
          .map((id) => `'${id}'`)
          .join(',');
        const url = `https://graph.microsoft.com/v1.0/users?$select=id,displayName&$filter=id in (${list})`;
        const res = await f(url, { headers: { Authorization: `Bearer ${await token()}` } });
        if (!res.ok) throw new Error(`Graph users lookup failed: ${res.status}`);
        const body = (await res.json()) as { value: { id: string; displayName?: string | null }[] };
        for (const u of body.value) {
          const name = u.displayName?.trim();
          if (name && !name.includes('@')) out.set(u.id.toLowerCase(), name);
        }
      }
      return out;
    },
  };
}
