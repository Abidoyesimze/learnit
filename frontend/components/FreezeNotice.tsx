"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Snowflake } from "@/components/icons";
import { useMe } from "@/lib/useMe";
import { useToday } from "@/lib/useToday";
import { Button, ButtonLink, Notice } from "./ui";
import { Sheet } from "./ui/Sheet";

const seen = (kind: string, date: string) => `learnit:freeze:${kind}:${date}`;
const read = (k: string) => { try { return localStorage.getItem(k) === "1"; } catch { return false; } };
const mark = (k: string) => { try { localStorage.setItem(k, "1"); } catch { /* private mode: it shows again next visit */ } };
const when = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

/**
 * Two messages about a streak freeze, from one source (the freeze record the server returns with today's status):
 * 1. The day after a miss: a notice on Home saying a day was missed, a freeze covered it and the streak is safe.
 * 2. A day after that: a popup asking for a lesson now, if today's lesson is still not done. It waits behind any other popup.
 * Each shows once per freeze. "Not now" and closing both count as seen.
 */
export function FreezeNotice() {
  const { data: me } = useMe();
  const t = useToday().data;
  const f = t?.freeze;
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const [popupSeen, setPopupSeen] = useState(true);

  useEffect(() => { if (f) setPopupSeen(read(seen("popup", f.date))); }, [f]);
  const eligible = !!me?.onboarded && !!t && !!f && f.daysAgo === 2 && !t.todayDone && t.streak > 0 && !popupSeen && !open;
  useEffect(() => {
    if (!eligible) return;
    const id = setInterval(() => {
      if (document.querySelector('[role="dialog"]')) return;
      setOpen(true);
    }, 3000);
    return () => clearInterval(id);
  }, [eligible]);

  if (!t || !f || !me?.onboarded) return null;
  const close = () => { mark(seen("popup", f.date)); setPopupSeen(true); setOpen(false); };
  const left = t.freezesRemaining;
  const leftText = left === 0 ? "You have no freezes left." : `You have ${left} freeze${left === 1 ? "" : "s"} left.`;

  return (
    <>
      {f.daysAgo === 1 && !t.todayDone && left === 0 ? (
        // No freeze left and today's lesson not done: the streak really does end if today is missed, so say so plainly.
        <Notice tone="warning" title={`Take a lesson today or lose your ${t.streak}-day streak`}
          action={<ButtonLink size="sm" href="/learn" iconRight={ArrowRight}>Start a lesson</ButtonLink>}>
          A freeze covered yesterday and you have none left. If you miss today, your streak goes back to 0.
        </Notice>
      ) : f.daysAgo === 1 && !hidden && !read(seen("notice", f.date)) && (
        <Notice tone="info" title="You missed yesterday" action={<Button size="sm" variant="ghost" onClick={() => { mark(seen("notice", f.date)); setHidden(true); }}>Got it</Button>}>
          A streak freeze covered it, so your {t.streak}-day streak is safe. {leftText}
        </Notice>
      )}
      <Sheet modal open={open} onClose={close} title={left === 0 ? "Your streak is on the line" : "Take a lesson now"}>
        <div className="grid gap-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-input bg-sunken text-ink-2"><Snowflake size={18} strokeWidth={1.85} aria-hidden /></span>
            <p className="pt-1 text-[15px] text-ink-2">
              A streak freeze covered {when(f.date)}. {leftText}{" "}
              {left === 0 ? `If you miss today, your ${t.streak}-day streak ends. Do 1 lesson now to keep it.` : `Do 1 lesson today to keep your ${t.streak}-day streak going.`}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <ButtonLink size="lg" block href="/learn" iconRight={ArrowRight} onClick={close}>Start a lesson</ButtonLink>
            <Button size="lg" variant="ghost" block onClick={close}>Not now</Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
