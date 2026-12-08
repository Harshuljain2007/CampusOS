interface CampusLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const ICON_SIZES = {
  sm: 'w-7 h-7',
  md: 'w-8 h-8',
  lg: 'w-16 h-16',
} as const;

const TEXT_SIZES = {
  sm: 'text-lg',
  md: 'text-xl',
  lg: 'text-3xl',
} as const;

export function CampusLogo({
  size = 'md',
  showWordmark = true,
  className = '',
}: CampusLogoProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <svg
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={`${ICON_SIZES[size]} shrink-0`}
      >
        <rect width="64" height="64" rx="16" fill="#0F172A" />
        <path
          d="M32 14L48 23.2V40.8L32 50L16 40.8V23.2L32 14Z"
          stroke="#3B82F6"
          strokeWidth="2.75"
          strokeLinejoin="round"
        />
        <path
          d="M32 21L41 26.2V37.8L32 43L23 37.8V26.2L32 21Z"
          fill="#2563EB"
          fillOpacity="0.25"
          stroke="#FFFFFF"
          strokeWidth="2.25"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="32" r="4" fill="#FFFFFF" />
        <circle cx="32" cy="14" r="2.8" fill="#60A5FA" />
        <circle cx="48" cy="23.2" r="2.5" fill="#60A5FA" />
        <circle cx="16" cy="40.8" r="2.5" fill="#60A5FA" />
      </svg>

      {showWordmark && (
        <span
          className={`${TEXT_SIZES[size]} font-bold tracking-tight text-slate-900 font-display whitespace-nowrap`}
        >
          CampusOS
        </span>
      )}
    </div>
  );
}
