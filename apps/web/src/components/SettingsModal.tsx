import { useEffect, useState, type ReactNode } from 'react';
import { api, type UserSettings } from '../lib/api';
import { logoutUrl } from '../auth';
import type { Prefs, Theme } from '../lib/prefs';
import { Modal } from './Modal';
import { sounds } from '../lib/sounds';

interface Props {
  prefs: Prefs;
  update: (p: Partial<Prefs>) => void;
  /** Hard mode can only change before the first guess of a game. */
  hardModeLocked: boolean;
  gameHardMode: boolean;
  /** The name other players see (from /api/me). Null while loading. */
  userName: string | null;
  onClose: () => void;
}

function Row({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-q-mist py-4 dark:border-q-absent-dark">
      <div>
        <p className="font-heading font-bold text-q-ink dark:text-white">{title}</p>
        <p className="font-sans text-xs">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function Switch({ on, disabled, label, onChange }: { on: boolean; disabled?: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-q-blue' : 'bg-q-grey dark:bg-q-absent-dark'}`}
    >
      <span className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
    </button>
  );
}

const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Saved on the server (the scheduled jobs read them), unlike the device preferences. */
function useServerSettings() {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    api.settings().then(setSettings, () => setError(true));
  }, []);
  const change = (key: keyof UserSettings, v: boolean) => {
    const before = settings;
    if (before) setSettings({ ...before, [key]: v });
    api.updateSettings({ [key]: v }).then(setSettings, () => {
      setSettings(before);
      setError(true);
    });
  };
  return { settings, error, change };
}

function ServerSwitch({ server, setting, label }: { server: ReturnType<typeof useServerSettings>; setting: keyof UserSettings; label: string }) {
  if (server.error && !server.settings) return <span className="font-sans text-xs">Unavailable</span>;
  return <Switch label={label} on={server.settings?.[setting] ?? false} disabled={!server.settings} onChange={(v) => server.change(setting, v)} />;
}

export function SettingsModal({ prefs, update, hardModeLocked, gameHardMode, userName, onClose }: Props) {
  const server = useServerSettings();
  return (
    <Modal title="Settings" onClose={onClose}>
      <Row
        title="Hard mode"
        hint={hardModeLocked ? "Can only be changed before today's first guess." : 'Any revealed hints must be used in later guesses.'}
      >
        <Switch
          label="Hard mode"
          on={hardModeLocked ? gameHardMode : prefs.hardMode}
          disabled={hardModeLocked}
          onChange={(v) => update({ hardMode: v })}
        />
      </Row>
      <Row title="High contrast" hint="Blue and orange tiles, easier to tell apart.">
        <Switch label="High contrast" on={prefs.highContrast} onChange={(v) => update({ highContrast: v })} />
      </Row>
      <Row title="Sounds" hint="Key clicks, tile reveals and a fanfare when you solve it.">
        <Switch
          label="Sounds"
          on={prefs.sounds}
          onChange={(v) => {
            update({ sounds: v });
            // Turned on by this click, so the browser allows audio: play a short preview.
            if (v) {
              sounds.setEnabled(true);
              sounds.preview();
            }
          }}
        />
      </Row>
      <Row title="Monthly email" hint="A roundup of your month and the company leaderboard.">
        <ServerSwitch server={server} setting="monthlyEmail" label="Monthly email" />
      </Row>
      <Row title="Teams reminder" hint="A lunchtime message from the QWordle app in Teams if you haven't played yet.">
        <ServerSwitch server={server} setting="teamsReminder" label="Teams reminder" />
      </Row>
      <Row title="Theme" hint="Light, dark or match your device.">
        <div className="flex overflow-hidden rounded-md border border-q-blue" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={prefs.theme === t.value}
              onClick={() => update({ theme: t.value })}
              className={`px-3 py-1.5 font-sans text-sm font-bold ${prefs.theme === t.value ? 'bg-q-blue text-white' : 'text-q-blue dark:text-white'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Row>
      <p className="mt-4 font-sans text-sm">
        {userName ? (
          <>
            Signed in as <strong>{userName}</strong>.
          </>
        ) : (
          'Signed in.'
        )}{' '}
        <a href={logoutUrl} className="text-q-blue underline dark:text-q-sky">
          Sign out
        </a>
      </p>
    </Modal>
  );
}
