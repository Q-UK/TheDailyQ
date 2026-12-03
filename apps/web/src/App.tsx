import { useEffect, useState } from 'react';
import { getClientPrincipal, type ClientPrincipal } from './auth';
import { SignIn } from './components/SignIn';
import { Game } from './Game';

export function App() {
  const [principal, setPrincipal] = useState<ClientPrincipal | null | undefined>(undefined);

  useEffect(() => {
    getClientPrincipal().then(setPrincipal, () => setPrincipal(null));
  }, []);

  if (principal === undefined) return null;
  if (principal) return <Game principal={principal} />;

  return <SignIn />;
}
