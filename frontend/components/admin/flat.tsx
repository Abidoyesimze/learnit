import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * A section of an admin page, not a box: no border, no fill, no shadow. Space and a short heading group the content.
 * It takes the same props as the old Card so pages could switch by changing one import. Any padding a caller passes is dropped,
 * because a flat section has none.
 */
export function Card({ className, children, ...rest }: { className?: string; children?: ReactNode } & Omit<React.HTMLAttributes<HTMLDivElement>, "className">) {
  const layout = (className ?? "").replace(/(^|\s)p[xytblr]?-\d+(\.\d+)?(?=\s|$)/g, " ").trim();
  return <section className={cn("min-w-0", layout)} {...rest}>{children}</section>;
}

/** A section heading: a short title, an optional one-line hint, and an optional action at the end. */
export function CardHeader({ title, description, action, className, id }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string; id?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        <h2 id={id} className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
