/* eslint-disable @next/next/no-img-element */
/** The official round token logos, as small static images. */
export function GdIcon({ size = 36 }: { size?: number }) {
  return <img src="/tokens/gd.png" alt="" width={size} height={size} className="shrink-0 rounded-full" />;
}

export function CeloIcon({ size = 36 }: { size?: number }) {
  return <img src="/tokens/celo.png" alt="" width={size} height={size} className="shrink-0 rounded-full" />;
}
