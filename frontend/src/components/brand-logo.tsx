"use client";

export function BrandLogo({
  size = 40,
  showText = true,
}: {
  size?: number;
  showText?: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-3">
      <svg
        width={size}
        height={size}
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="bh-logo-grad" x1="4" y1="4" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--palette-primary)" />
            <stop offset="100%" stopColor="color-mix(in oklch, var(--palette-primary) 70%, var(--palette-ink))" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="40" height="40" rx="12" fill="url(#bh-logo-grad)" />
        {/* Protective clinical shield + maternal heart */}
        <path
          d="M22 10.5C17.5 10.5 13.5 12.2 12 13.2V21.5C12 27.9 16.4 32.5 22 34.5C27.6 32.5 32 27.9 32 21.5V13.2C30.5 12.2 26.5 10.5 22 10.5Z"
          fill="white"
          fillOpacity="0.16"
          stroke="white"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Medical cross */}
        <path
          d="M22 16.2V26.8M16.7 21.5H27.3"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Warm accent pulse dot */}
        <circle cx="31.5" cy="12.5" r="4" fill="var(--palette-accent)" stroke="white" strokeWidth="1.5" />
      </svg>
      {showText && (
        <div>
          <p className="font-display text-base font-extrabold leading-none text-[var(--foreground)]">
            BabyHealth
          </p>
          <p className="mt-1 text-[10px] font-bold tracking-[0.22em] text-[var(--primary)]">
            GUARD
          </p>
        </div>
      )}
    </div>
  );
}
