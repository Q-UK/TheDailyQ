import { useEffect, useState } from 'react';
import { getClientPrincipal, loginUrl, logoutUrl, type ClientPrincipal } from './auth';

interface Me {
  userId: string;
  name: string;
}

export function App() {
  const [principal, setPrincipal] = useState<ClientPrincipal | null | undefined>(undefined);
  const [me, setMe] = useState<Me | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    getClientPrincipal().then(setPrincipal, () => setPrincipal(null));
  }, []);

  useEffect(() => {
    if (!principal) return;
    fetch('/api/me')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`API returned ${r.status}`))))
      .then(setMe, (e: Error) => setApiError(e.message));
  }, [principal]);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-3xl font-bold tracking-tight">Qualco Word Game</h1>

      {principal === undefined && <p className="text-zinc-500">Loading…</p>}

      {principal === null && (
        <a
          href={loginUrl}
          className="rounded-md bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700"
        >
          Sign in with Microsoft
        </a>
      )}

      {principal && (
        <>
          <p>
            Signed in as <strong>{me?.name ?? principal.userDetails}</strong>
          </p>
          {apiError && <p className="text-red-600 dark:text-red-400">{apiError}</p>}
          <p className="text-zinc-500">Today's puzzle is coming soon.</p>
          <a href={logoutUrl} className="text-sm underline text-zinc-500">
            Sign out
          </a>
        </>
      )}
    </main>
  );
}
