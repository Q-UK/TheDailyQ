/**
 * The QWordle mark: a Qualco-blue tile with a white Q whose tail is a green
 * "correct" tile. Same artwork as public/favicon.svg and the Teams icons.
 */
export function LogoMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="15" fill="#2f5f9a" />
      <circle cx="29.5" cy="29.5" r="16" fill="none" stroke="#fff" strokeWidth="9" />
      <g transform="rotate(14 44.5 44.5)">
        <rect x="34.5" y="34.5" width="20" height="20" rx="5" fill="#2f5f9a" />
        <rect x="37" y="37" width="15" height="15" rx="3.5" fill="#89cca1" />
      </g>
    </svg>
  );
}

/** The mark followed by "Wordle", reading "QWordle". Screen readers hear "QWordle". */
export function Wordmark({ size = 'md', className = '' }: { size?: 'md' | 'lg'; className?: string }) {
  const lg = size === 'lg';
  return (
    <span className={`inline-flex items-center ${lg ? 'gap-2' : 'gap-1.5'} ${className}`}>
      <span className="sr-only">QWordle</span>
      <LogoMark className={`${lg ? 'h-12 w-12 -rotate-6 drop-shadow-md' : 'h-8 w-8'} shrink-0`} />
      <span aria-hidden="true" className="font-heading font-extrabold tracking-tight text-q-blue dark:text-white">
        Wordle
      </span>
    </span>
  );
}
