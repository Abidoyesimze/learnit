import { cn } from "@/lib/cn";

/** Joe, the conversation partner: a friendly drawn face in the app's own colours. Decorative, so it is hidden from screen readers. */
export function PartnerAvatar({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className={cn("shrink-0 rounded-full", className)}>
      <rect width="64" height="64" fill="#dce6de" />
      {/* shoulders and a coral jumper */}
      <path d="M8 64c1-12 11-18 24-18s23 6 24 18z" fill="#b9563e" />
      <path d="M26 47.5c1.8 3 4 4.5 6 4.5s4.2-1.5 6-4.5c-2-.9-4-1.3-6-1.3s-4 .4-6 1.3z" fill="#9a4631" />
      {/* neck */}
      <rect x="27.5" y="39" width="9" height="9" rx="3" fill="#c98f6b" />
      {/* ears */}
      <circle cx="19.5" cy="30" r="3.2" fill="#d9a07c" />
      <circle cx="44.5" cy="30" r="3.2" fill="#d9a07c" />
      {/* face */}
      <ellipse cx="32" cy="29" rx="12.5" ry="14" fill="#e3b08c" />
      {/* hair */}
      <path d="M19 28c-1.5-10 5-17 13.5-17 8 0 14 5.5 12.5 17-1-4.5-3-7-6-8.2-3.5 1.6-9.5 1.8-13.5-.2-3 1.4-5.6 4-6.5 8.4z" fill="#2b2f3a" />
      {/* eyes, brows, smile */}
      <circle cx="26.8" cy="30" r="1.5" fill="#0f172a" />
      <circle cx="37.2" cy="30" r="1.5" fill="#0f172a" />
      <path d="M24.5 26.2c1.2-.9 3-.9 4.2 0M35.3 26.2c1.2-.9 3-.9 4.2 0" fill="none" stroke="#2b2f3a" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M27.5 35.5c2.7 2.6 6.3 2.6 9 0" fill="none" stroke="#7a3f2e" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M30.5 32.5c.8.5 2.2.5 3 0" fill="none" stroke="#c98f6b" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
