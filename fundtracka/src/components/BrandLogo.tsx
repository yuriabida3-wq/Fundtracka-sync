interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

/**
 * Custom geometric FundTracka mark:
 * A rounded cobalt-to-teal tile containing an upward ledger pulse / track arrow
 * fused with a QR corner anchor representing direct, verifiable money flow.
 */
export function BrandLogo({ compact = false, className = '' }: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_4px_12px_rgba(37,99,235,0.28)]"
      >
        <defs>
          <linearGradient id="ftLogoGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="10" fill="url(#ftLogoGrad)" />
        {/* Stylized QR anchor frame */}
        <path
          d="M9 14.5V11C9 9.89543 9.89543 9 11 9H14.5"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M27 21.5V25C27 26.1046 26.1046 27 25 27H21.5"
          stroke="white"
          strokeOpacity="0.82"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Rising fund-tracking pulse & check bar */}
        <path
          d="M11 23L16 18L19.5 21L25.5 13.5"
          stroke="white"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M21 13.5H25.5V18"
          stroke="white"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span className="font-display text-[19px] font-bold tracking-tight whitespace-nowrap text-[#0B1026] dark:text-white">
          Fund<span className="text-[#2563EB] dark:text-[#3B82F6]">Tracka</span>
        </span>
      )}
    </span>
  );
}
