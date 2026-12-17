"use client";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Flame3D, Heart3D } from "@/components/art/Objects";
import { cn } from "@/lib/cn";
import { fmtWait, useProjectedLives, useSecondsUntil, type LivesInfo } from "./Lives";

type Key = "streak" | "lives";

/**
 * The learner's two live numbers as raised chips: streak and lives, each with a small 3D object and its word written out
 * ("8 day streak", "5 lives left") so a bare number never needs guessing. A tap explains it in a sentence (no hover needed),
 * including how many streak freezes are banked. 44px tap targets; a missing life shows how long until it is back.
 */
export function StatusChips({ streak, todayDone, freezes, lives: snapshot }: { streak: number; todayDone: boolean; freezes: number; lives: LivesInfo }) {
  const id = useId();
  const [open, setOpen] = useState<Key | null>(null);
  const lives = useProjectedLives(snapshot) ?? snapshot;
  const wait = useSecondsUntil(lives.nextAt);
  const empty = lives.lives === 0;

  const days = `${streak} ${streak === 1 ? "day" : "days"}`;
  const banked = freezes > 0 ? ` You have ${freezes} streak ${freezes === 1 ? "freeze" : "freezes"}: one covers a missed day.` : "";
  const chips: { key: Key; art: ReactNode; value: string; word: string; sub?: string; label: string; detail: string }[] = [
    {
      key: "streak", art: <Flame3D size={24} />, value: String(streak), word: "day streak",
      label: `Streak: ${days}`,
      detail: (todayDone ? `${days} streak. You have learned today, so it is safe.` : streak > 0 ? `${days} streak. Finish a lesson today to keep it going.` : "No streak yet. Finish a lesson today to start one.") + banked,
    },
    {
      key: "lives", art: <Heart3D size={24} className={empty ? "opacity-40 grayscale" : undefined} />, value: String(lives.lives), word: lives.lives === 1 ? "life left" : "lives left", sub: lives.lives < lives.max && lives.nextAt ? fmtWait(wait) : undefined,
      label: lives.lives >= lives.max ? `Lives: ${lives.max}, all full` : `Lives: ${lives.lives} of ${lives.max}`,
      detail: lives.lives >= lives.max ? `Your ${lives.max} lives are full. A wrong answer in a lesson costs one, and one comes back every 30 minutes.`
        : `${lives.lives} of ${lives.max} lives. A wrong answer costs one. The next one is back in ${fmtWait(wait)}.${empty ? " Lessons are paused until then." : ""}`,
    },
  ];
  const current = chips.find((c) => c.key === open);

  return (
    <div>
      <ul className="flex flex-wrap items-center gap-2" aria-label="Your status">
        {chips.map(({ key, art, value, word, sub, label }) => (
          <li key={key}>
            <button type="button" aria-label={label} aria-expanded={open === key} aria-controls={`${id}-detail`} onClick={() => setOpen(open === key ? null : key)}
              className={cn("inline-flex h-11 items-center gap-1.5 rounded-full bg-surface pl-2.5 pr-4 text-[15px] font-bold text-ink shadow-[inset_0_0_0_1.5px_var(--line),0_3px_0_var(--line)] transition duration-150 ease-soft hover:bg-canvas active:translate-y-[2px] active:shadow-[inset_0_0_0_1.5px_var(--line),0_1px_0_var(--line)] motion-reduce:active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage-500",
                open === key && "bg-canvas", key === "lives" && empty && "bg-sunken")}>
              {art}
              <span className="tabular">{value}</span>
              <span className="text-xs font-medium text-muted" aria-hidden>{word}</span>
              {sub && <span className="tabular text-xs font-medium text-muted" aria-hidden>{sub}</span>}
            </button>
          </li>
        ))}
      </ul>
      <p id={`${id}-detail`} role="status" className={cn("mt-2 max-w-[56ch] text-pretty text-sm leading-relaxed text-muted", !current && "sr-only")}>{current?.detail}</p>
    </div>
  );
}
