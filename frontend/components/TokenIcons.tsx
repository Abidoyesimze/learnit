/** Round token marks for the wallet rows. Drawn here so no image has to load. */
export function GdIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="shrink-0">
      <circle cx="20" cy="20" r="20" fill="#00aeff" />
      <text x="20" y="26.5" textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontWeight="700" fontSize="18" fill="#fff">G$</text>
    </svg>
  );
}

export function CeloIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="shrink-0">
      <circle cx="20" cy="20" r="20" fill="#fcff52" />
      <path d="M26 14.5a8 8 0 1 0 0 11" fill="none" stroke="#111" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  );
}
