/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/cn";
import { LANGS } from "@/lib/languages";

const initialsOf = (name: string) => name.replace(/^@/, "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";

/** Profile photo, or soft sage initials when there is none. */
export function Avatar({ src, name, size = 40, className = "" }: { src?: string | null; name: string; size?: number; className?: string }) {
  const style = { width: size, height: size };
  if (src) return <img src={src} alt="" width={size} height={size} style={style} className={cn("shrink-0 rounded-full object-cover ring-1 ring-black/5", className)} />;
  return (
    <span aria-hidden style={{ ...style, fontSize: size * 0.38 }} className={cn("grid shrink-0 place-items-center rounded-full bg-sage-100 font-semibold tracking-tight text-sage-700", className)}>
      {initialsOf(name)}
    </span>
  );
}

/** A learner's photo with a tiny flag on the corner for the language they are learning. Unknown courses show no flag. */
export function LearnerAvatar({ src, name, course, size = 32, className = "" }: { src?: string | null; name: string; course?: string | null; size?: number; className?: string }) {
  const l = course ? LANGS.find((x) => x.code === course) : undefined;
  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      <Avatar src={src} name={name} size={size} />
      {l && (
        <span title={`Learning ${l.english}`} className="absolute -bottom-px -right-px block overflow-hidden rounded-full ring-[1.5px] ring-surface" style={{ width: 11, height: 11 }}>
          <img src={l.flag} alt={`Learning ${l.english}`} width={11} height={11} className="h-full w-full object-cover" />
        </span>
      )}
    </span>
  );
}
