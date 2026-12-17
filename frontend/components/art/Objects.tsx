/**
 * Small dimensional objects (soft 3D, drawn as SVG): each has a ground shadow, a highlight and a darker side, so it reads as a
 * raised object next to flat text. They are decoration unless a label is given. A few hundred bytes each; no images, no 3D engine.
 */
type P = { size?: number; className?: string; label?: string };
const base = (size: number, className: string | undefined, label: string | undefined) => ({
  width: size, height: size, viewBox: "0 0 64 64", className,
  ...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true as const }),
});
const Shadow = () => <ellipse cx="32" cy="58" rx="18" ry="3.5" fill="#0f172a" opacity=".14" />;

export function Book3D({ size = 40, className, label }: P) {
  return (
    <svg {...base(size, className, label)}><Shadow />
      <rect x="10" y="12" width="44" height="42" rx="6" fill="#2559b3" /><rect x="13" y="12" width="38" height="40" rx="4" fill="#3b82e6" />
      <rect x="18" y="18" width="26" height="4" rx="2" fill="#fff" opacity=".85" /><rect x="18" y="26" width="18" height="3" rx="1.5" fill="#fff" opacity=".6" />
      <path d="M13 14h38" stroke="#fff" opacity=".35" strokeWidth="2" /><rect x="10" y="46" width="44" height="8" rx="4" fill="#f4f7fd" />
    </svg>
  );
}
export function Bubble3D({ size = 40, className, label }: P) {
  return (
    <svg {...base(size, className, label)}><Shadow />
      <path d="M12 12h40a6 6 0 0 1 6 6v22a6 6 0 0 1-6 6H30l-10 9v-9h-8a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6z" fill="#a899ea" />
      <path d="M12 12h40a6 6 0 0 1 6 6v4H6v-4a6 6 0 0 1 6-6z" fill="#fff" opacity=".28" />
      <circle cx="21" cy="30" r="3.5" fill="#fff" /><circle cx="32" cy="30" r="3.5" fill="#fff" /><circle cx="43" cy="30" r="3.5" fill="#fff" />
    </svg>
  );
}
export function Trophy3D({ size = 40, className, label }: P) {
  return (
    <svg {...base(size, className, label)}><Shadow />
      <path d="M18 8h28v16a14 14 0 0 1-28 0z" fill="#f6c445" /><path d="M18 8h12v30a14 14 0 0 1-12-14z" fill="#fff" opacity=".35" />
      <path d="M18 12H8v6a10 10 0 0 0 10 10M46 12h10v6a10 10 0 0 1-10 10" fill="none" stroke="#e0a91e" strokeWidth="4" />
      <rect x="29" y="38" width="6" height="8" fill="#e0a91e" /><rect x="21" y="46" width="22" height="8" rx="3" fill="#2559b3" />
    </svg>
  );
}
export function Star3D({ size = 40, className, label }: P) {
  return (
    <svg {...base(size, className, label)}><Shadow />
      <path d="M32 6l7.6 15.6 17 2.4-12.3 12 2.9 17L32 45l-15.2 8 2.9-17L7.4 24l17-2.4z" fill="#f6c445" />
      <path d="M32 6l7.6 15.6-7.6 4z" fill="#fff" opacity=".4" /><path d="M32 45l15.2 8-2.9-17-12.3 4z" fill="#e0a91e" opacity=".55" />
    </svg>
  );
}
export function Coin3D({ size = 40, className, label }: P) {
  return (
    <svg {...base(size, className, label)}><Shadow />
      <circle cx="32" cy="30" r="24" fill="#e0a91e" /><circle cx="32" cy="28" r="24" fill="#f6c445" />
      <circle cx="32" cy="28" r="17" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" />
      <text x="32" y="35" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="700" fontSize="20" fill="#7a5600">G$</text>
    </svg>
  );
}
export function Flame3D({ size = 40, className, label }: P) {
  return (
    <svg {...base(size, className, label)}><Shadow />
      <path d="M32 6c3 10 14 16 14 30a14 14 0 0 1-28 0c0-8 5-11 6-18 4 3 6 6 6 10 2-6 2-14 2-22z" fill="#e07a5f" />
      <path d="M32 30c2 6 8 8 8 16a8 8 0 0 1-16 0c0-6 6-8 8-16z" fill="#f6c445" />
      <path d="M26 22c0-6 2-9 4-12" stroke="#fff" opacity=".4" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}
export function Heart3D({ size = 40, className, label }: P) {
  return (
    <svg {...base(size, className, label)}>
      <ellipse cx="32" cy="58" rx="16" ry="3.2" fill="#0f172a" opacity=".14" />
      <path d="M32 54S10 40 10 24a11 11 0 0 1 22-5 11 11 0 0 1 22 5c0 16-22 30-22 30z" fill="#d9775c" />
      <path d="M20 18a7 7 0 0 1 9 2" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}
const MEDAL = { 1: ["#f6c445", "#d9a516"], 2: ["#d5dbe3", "#a9b3c0"], 3: ["#e3a274", "#b8774b"] } as const;
export function Medal3D({ rank, size = 34, className }: { rank: 1 | 2 | 3; size?: number; className?: string }) {
  const [face, side] = MEDAL[rank];
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`Rank ${rank}`} className={className}>
      <path d="M20 4h10l6 16H26zM44 4H34l-6 16h10z" fill="#3b82e6" /><path d="M34 4h10l-6 16h-6z" fill="#2559b3" />
      <ellipse cx="32" cy="60" rx="14" ry="3" fill="#0f172a" opacity=".14" />
      <circle cx="32" cy="40" r="18" fill={side} /><circle cx="32" cy="38" r="18" fill={face} />
      <circle cx="32" cy="38" r="12" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2.5" />
      <text x="32" y="44" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="800" fontSize="16" fill="#0f172a" fillOpacity=".7">{rank}</text>
    </svg>
  );
}

export function Phone3D({ size = 48, className, label }: P) {
  return (
    <svg {...base(size, className, label)}>
      <ellipse cx="32" cy="59" rx="15" ry="3" fill="#0f172a" opacity=".14" />
      <rect x="17" y="5" width="30" height="52" rx="7" fill="#1e293b" /><rect x="19" y="5" width="28" height="50" rx="6" fill="#334155" />
      <rect x="21" y="10" width="24" height="38" rx="3" fill="#f8f6f1" />
      <rect x="25" y="15" width="7" height="7" rx="2" fill="#23803f" /><rect x="34" y="15" width="7" height="7" rx="2" fill="#b9563e" />
      <rect x="25" y="25" width="7" height="7" rx="2" fill="#3b82e6" /><rect x="34" y="25" width="7" height="7" rx="2" fill="#f6c445" />
      <rect x="29" y="51" width="8" height="2" rx="1" fill="#94a3b8" /><path d="M20 8h24" stroke="#fff" strokeOpacity=".2" strokeWidth="2" />
    </svg>
  );
}
