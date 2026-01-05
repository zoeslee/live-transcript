'use client';

interface MobileMenuToggleProps {
  onClick: () => void;
  sessionCount: number;
}

export function MobileMenuToggle({ onClick, sessionCount }: MobileMenuToggleProps) {
  return (
    <button
      onClick={onClick}
      className="md:hidden relative p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors"
      aria-label="Toggle session menu"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className="w-6 h-6 text-zinc-700 dark:text-zinc-300"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M4 6h16M4 12h16M4 18h16"
        />
      </svg>
      {sessionCount > 0 && (
        <span className="absolute -top-1 -right-1 w-5 h-5 bg-blue-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
          {sessionCount > 9 ? '9+' : sessionCount}
        </span>
      )}
    </button>
  );
}
