import { useCallback, useRef, useState } from 'react';

export interface Toast {
  id: number;
  text: string;
}

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const show = useCallback((text: string, ms = 1600) => {
    const id = next.current++;
    setToasts((t) => [...t, { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms);
  }, []);
  return { toasts, show };
}

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex flex-col items-center gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="animate-toast rounded-md bg-q-ink px-4 py-3 font-sans text-sm font-bold text-white shadow-lg dark:bg-white dark:text-q-ink">
          {t.text}
        </div>
      ))}
    </div>
  );
}
