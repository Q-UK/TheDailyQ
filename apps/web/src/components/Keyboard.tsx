import type { Colour } from '@qualco-wordle/engine';
import { BackspaceIcon } from './icons';
import { colourClasses } from './Tile';

const ROWS = ['qwertyuiop', 'asdfghjkl', '+zxcvbnm-'];

interface KeyboardProps {
  states: Map<string, Colour>;
  highContrast: boolean;
  disabled: boolean;
  onKey: (key: string) => void;
}

export function Keyboard({ states, highContrast, disabled, onKey }: KeyboardProps) {
  return (
    <div className="w-full max-w-[500px] select-none space-y-2 px-2" aria-label="Keyboard">
      {ROWS.map((row, r) => (
        <div key={r} className="flex justify-center gap-1.5">
          {r === 1 && <div className="flex-[0.5]" />}
          {[...row].map((k) => {
            const special = k === '+' || k === '-';
            const state = special ? undefined : states.get(k);
            const look = state
              ? colourClasses(state, highContrast)
              : 'bg-q-mist text-q-ink hover:bg-[#dcdbe0] dark:bg-q-key-dark dark:text-white dark:hover:bg-q-slate dark:hover:text-q-ink';
            return (
              <button
                key={k}
                type="button"
                disabled={disabled}
                onClick={() => onKey(k === '+' ? 'Enter' : k === '-' ? 'Backspace' : k)}
                aria-label={k === '+' ? 'Enter' : k === '-' ? 'Backspace' : `${k}${state ? `, ${state}` : ''}`}
                className={`flex h-14 items-center justify-center rounded-md font-sans font-bold uppercase transition-colors disabled:opacity-60 ${
                  special ? 'flex-[1.5] text-xs' : 'flex-1 text-base'
                } ${look}`}
              >
                {k === '+' ? 'Enter' : k === '-' ? <BackspaceIcon /> : k}
              </button>
            );
          })}
          {r === 1 && <div className="flex-[0.5]" />}
        </div>
      ))}
    </div>
  );
}
