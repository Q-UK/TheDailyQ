import { useCallback, useEffect, useState } from 'react';
import type { ClientPrincipal } from './auth';
import { Board } from './components/Board';
import { Header } from './components/Header';
import { HelpModal } from './components/HelpModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { RivalsModal } from './components/RivalsModal';
import { api } from './lib/api';
import { Keyboard } from './components/Keyboard';
import { Button } from './components/Modal';
import { NoPuzzle } from './components/NoPuzzle';
import { SettingsModal } from './components/SettingsModal';
import { StatsModal } from './components/StatsModal';
import { Toasts, useToasts } from './components/Toasts';
import { usePrefs } from './lib/prefs';
import { sounds } from './lib/sounds';
import { useGame } from './lib/useGame';

type Panel = 'help' | 'stats' | 'leaderboard' | 'rivals' | 'settings' | null;
const SEEN_HELP = 'dailyq.seenHelp';

export function Game({ principal }: { principal: ClientPrincipal }) {
  const { prefs, update, dark } = usePrefs();
  useEffect(() => sounds.setEnabled(prefs.sounds), [prefs.sounds]);
  const { toasts, show } = useToasts();
  const [panel, setPanel] = useState<Panel>(null);
  const [rivalInvites, setRivalInvites] = useState(0);
  const [myName, setMyName] = useState<string | null>(null);
  useEffect(() => {
    api.rivals().then((r) => setRivalInvites(r.incoming.length), () => {});
    api.me().then((m) => setMyName(m.name), () => {});
  }, []);
  const openStats = useCallback(() => setPanel('stats'), []);
  const g = useGame({ hardModePref: prefs.hardMode, toast: show, onFinished: openStats });

  // First visit: show how to play.
  useEffect(() => {
    try {
      if (!localStorage.getItem(SEEN_HELP)) {
        setPanel('help');
        localStorage.setItem(SEEN_HELP, '1');
      }
    } catch {
      /* storage unavailable */
    }
  }, []);

  // Physical keyboard.
  const { press } = g;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (panel || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter' || e.key === 'Backspace' || /^[a-z]$/i.test(e.key)) {
        e.preventDefault();
        press(e.key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel, press]);

  const t = g.today;
  return (
    <div className="flex min-h-full flex-col bg-white text-q-ink dark:bg-q-night dark:text-white">
      {t?.testClock && (
        <div className="bg-q-orange px-3 py-1 text-center font-sans text-xs font-bold text-q-ink">
          {t.testClock} (not production)
        </div>
      )}
      <Header
        puzzleNumber={t?.puzzleNumber ?? null}
        onHelp={() => setPanel('help')}
        onStats={() => setPanel('stats')}
        onLeaderboard={() => setPanel('leaderboard')}
        onRivals={() => setPanel('rivals')}
        rivalInvites={rivalInvites}
        onSettings={() => setPanel('settings')}
      />
      <Toasts toasts={toasts} />

      {!t && !g.loadError && <p className="m-auto font-sans text-q-text">Loading…</p>}
      {g.loadError && (
        <div className="m-auto flex flex-col items-center gap-3 font-sans">
          <p>Couldn't load today's puzzle.</p>
          <Button onClick={g.reload}>Try again</Button>
        </div>
      )}
      {t && t.puzzleNumber == null && <NoPuzzle today={t} onStats={() => setPanel('stats')} />}
      {t && t.puzzleNumber != null && (
        <main className="mx-auto flex w-full max-w-[500px] flex-1 flex-col items-center justify-between gap-4 py-4">
          <div className="flex w-full flex-1 items-center justify-center px-6">
            <Board
              guesses={g.guesses}
              input={g.input}
              highContrast={prefs.highContrast}
              revealRow={g.revealRow}
              bounceRow={g.bounceRow}
              shake={g.shake}
              busy={g.playing && g.locked}
            />
          </div>
          {g.hardMode && <p className="font-sans text-xs font-bold text-q-slate">Hard mode</p>}
          <Keyboard states={g.keyStates} highContrast={prefs.highContrast} disabled={g.locked} onKey={g.press} />
        </main>
      )}

      {panel === 'help' && <HelpModal highContrast={prefs.highContrast} onClose={() => setPanel(null)} />}
      {panel === 'stats' && t && (
        <StatsModal today={t} game={g.game} highContrast={prefs.highContrast} dark={dark} toast={show} onLeaderboard={() => setPanel('leaderboard')} onClose={() => setPanel(null)} />
      )}
      {panel === 'leaderboard' && <LeaderboardModal onClose={() => setPanel(null)} />}
      {panel === 'rivals' && <RivalsModal onClose={() => setPanel(null)} onChange={(r) => setRivalInvites(r.incoming.length)} />}
      {panel === 'settings' && (
        <SettingsModal
          prefs={prefs}
          update={update}
          hardModeLocked={g.guesses.length > 0}
          gameHardMode={g.hardMode}
          userName={myName}
          onClose={() => setPanel(null)}
        />
      )}
    </div>
  );
}
