import type { CSSProperties } from "react";

/**
 * Font sizes for the big hero number, shrunk by how many characters it has so a balance in the millions stays on screen.
 * Mono digits are about 0.56em wide with the tight tracking used here. The room left for the digits is about 235px on a 360px phone
 * (360 less the page and panel padding, less the "G$" unit) and about 380px from the `sm` breakpoint up (the claim button takes the rest).
 * Use with: className="text-[length:var(--hero-m)] sm:text-[length:var(--hero-d)]" style={heroSize(text)}.
 */
export function heroSize(text: string): CSSProperties {
  const n = Math.max(1, text.length);
  const m = Math.min(52, Math.floor(235 / (0.56 * n)));
  const d = Math.min(68, Math.floor(380 / (0.56 * n)));
  return { "--hero-m": `${m}px`, "--hero-d": `${d}px` } as CSSProperties;
}
