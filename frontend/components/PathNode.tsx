import Link from "next/link";
import { Award, Check, Clock, Lock, Play } from "@/components/icons";
import { cn } from "@/lib/cn";

export type NodeState = "passed" | "next" | "locked" | "cooldown";

/** One stop on the learning path. The ring around it has one segment per stop in the unit, filled as the learner gets through them. */
export function PathNode({ href, state, done, total, size = 72, kind = "lesson", label }: { href?: string; state: NodeState; done: number; total: number; size?: number; kind?: "lesson" | "checkpoint"; label: string }) {
  const stroke = Math.round(size * 0.095);
  const r = (size - stroke) / 2;
  const n = Math.max(1, total);
  const filled = state === "passed" ? n : state === "next" ? Math.min(n, Math.max(0, done)) : 0;
  const gap = n > 1 ? 0.16 : 0; // radians left between segments
  const seg = (2 * Math.PI) / n;
  const point = (a: number) => [size / 2 + r * Math.cos(a), size / 2 + r * Math.sin(a)];
  const on = state === "next" ? "var(--coral-600)" : "var(--sage-600)";
  const Icon = state === "passed" ? Check : state === "next" ? (kind === "checkpoint" ? Award : Play) : state === "cooldown" ? Clock : kind === "checkpoint" ? Award : Lock;
  // The edge under the button is drawn inside it, so the button stays centred in its ring.
  const face =
    state === "passed" ? "bg-sage-600 text-white shadow-[inset_0_-4px_0_var(--sage-700)]"
    : state === "next" ? "bg-coral-600 text-white shadow-[inset_0_-4px_0_var(--coral-700)]"
    : "bg-surface text-muted ring-1 ring-inset ring-line-strong";
  const inner = (
    <span className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0" aria-hidden>
        {Array.from({ length: n }, (_, i) => {
          const a0 = -Math.PI / 2 + i * seg + gap / 2, a1 = a0 + seg - gap;
          const [x0, y0] = point(a0), [x1, y1] = point(a1);
          const d = n === 1 ? `M${size / 2} ${stroke / 2} A${r} ${r} 0 1 1 ${size / 2 - 0.01} ${stroke / 2}` : `M${x0} ${y0} A${r} ${r} 0 ${seg - gap > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
          return <path key={i} d={d} fill="none" strokeWidth={stroke} strokeLinecap="round" stroke={i < filled ? on : "var(--line-strong, #e2dccf)"} style={{ transition: "stroke 400ms ease" }} />;
        })}
      </svg>
      <span className={cn("relative grid place-items-center rounded-full transition duration-200", face)} style={{ width: size - stroke * 2 - 10, height: size - stroke * 2 - 10 }}>
        <Icon size={kind === "checkpoint" ? 26 : 22} strokeWidth={state === "passed" ? 3 : 2} className={state === "next" && kind === "lesson" ? "translate-x-px fill-current" : ""} aria-hidden />
      </span>
    </span>
  );
  const open = state === "passed" || state === "next";
  if (!open || !href) return <span role="img" aria-label={`${label}, ${state === "cooldown" ? "try again later" : "locked"}`} className="block">{inner}</span>;
  return (
    <Link href={href} aria-label={`${label}, ${state === "passed" ? "completed, replay" : "start"}`}
      className="block rounded-full transition duration-200 ease-soft hover:-translate-y-0.5 active:translate-y-0.5 active:scale-[0.97]">
      {inner}
    </Link>
  );
}
