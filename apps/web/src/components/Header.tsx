import { HelpIcon, SettingsIcon, StatsIcon, TrophyIcon } from './icons';

interface Props {
  puzzleNumber: number | null;
  onHelp: () => void;
  onStats: () => void;
  onLeaderboard: () => void;
  onSettings: () => void;
}

const iconButton = 'rounded-md p-2 text-q-blue hover:bg-q-mist dark:text-white dark:hover:bg-q-night-2';

export function Header({ puzzleNumber, onHelp, onStats, onLeaderboard, onSettings }: Props) {
  return (
    <header className="border-b-4 border-q-blue bg-white dark:bg-q-night">
      <div className="mx-auto flex h-14 max-w-[500px] items-center justify-between px-2">
        <button type="button" className={iconButton} onClick={onHelp} aria-label="How to play">
          <HelpIcon />
        </button>
        <h1 className="flex items-baseline gap-2 font-heading text-2xl font-extrabold tracking-tight text-q-blue dark:text-white">
          The Daily Q
          {puzzleNumber != null && <span className="text-sm font-bold text-q-slate">#{puzzleNumber}</span>}
        </h1>
        <div className="flex">
          <button type="button" className={iconButton} onClick={onLeaderboard} aria-label="Leaderboard">
            <TrophyIcon />
          </button>
          <button type="button" className={iconButton} onClick={onStats} aria-label="Statistics">
            <StatsIcon />
          </button>
          <button type="button" className={iconButton} onClick={onSettings} aria-label="Settings">
            <SettingsIcon />
          </button>
        </div>
      </div>
    </header>
  );
}
