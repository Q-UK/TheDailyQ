import { useEffect, useState } from 'react';
import { getClientPrincipal, loginUrl, type ClientPrincipal } from './auth';
import { Game } from './Game';

export function App() {
  const [principal, setPrincipal] = useState<ClientPrincipal | null | undefined>(undefined);

  useEffect(() => {
    getClientPrincipal().then(setPrincipal, () => setPrincipal(null));
  }, []);

  if (principal === undefined) return null;
  if (principal) return <Game principal={principal} />;

  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-6 bg-white p-6 text-center dark:bg-q-night">
      <h1 className="font-heading text-4xl font-extrabold tracking-tight text-q-blue dark:text-white">The Daily Q</h1>
      <p className="max-w-xs font-sans text-q-text dark:text-[#c9d1dd]">
        A new five-letter word every weekday. Play with colleagues across Qualco UK.
      </p>
      <a href={loginUrl} className="rounded-md bg-q-blue px-5 py-2.5 font-sans font-bold text-white hover:bg-q-blue-dark">
        Sign in with Microsoft
      </a>
    </main>
  );
}
