import { useEffect, useRef, type ReactNode } from 'react';
import { CloseIcon } from './icons';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-q-ink/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg bg-white p-6 text-q-text shadow-xl dark:bg-q-night-2 dark:text-[#c9d1dd]"
      >
        <div className="mb-4 flex items-start justify-between">
          <h2 id="modal-title" className="font-heading text-xl font-bold text-q-blue dark:text-white">{title}</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="-m-1 rounded p-1 outline-none hover:bg-q-mist focus-visible:ring-2 focus-visible:ring-q-sky dark:hover:bg-q-absent-dark">
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Button({ children, onClick, className = '' }: { children: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-md bg-q-blue px-5 py-2.5 font-sans font-bold text-white hover:bg-q-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-q-sky ${className}`}
    >
      {children}
    </button>
  );
}
