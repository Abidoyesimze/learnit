import { cn } from "@/lib/cn";

/** A drawn scene from public/illustrations, shown with a text description for screen readers. */
export function Illustration({ scene, alt, className }: { scene: string; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small static SVG, nothing for next/image to optimise
    <img src={`/illustrations/${scene}.svg`} alt={alt} width={420} height={260} loading="lazy" decoding="async"
      className={cn("h-auto w-full rounded-card border border-line bg-surface", className)} />
  );
}
