"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useReducedMotion } from "motion/react";
import { useApi } from "@/lib/useApi";
import { useMe } from "@/lib/useMe";
import { langOf } from "@/lib/languages";
import { fmtGD } from "@learnit/backend/format";
import type { Today } from "@/lib/useToday";
import { Bubble3D, Flame3D, Star3D, Trophy3D } from "./art/Objects";
import { useVote } from "./VoteCard";
import { Button, buttonClass } from "./ui";
import { cn } from "@/lib/cn";

type Cohort = { id: number; start: number; end: number; settled: boolean; voided: boolean; mine: { stake: string } | null; progress: { required: string[]; done: boolean[]; completed: number } | null };
type ContestMe = { verified: boolean; qualified: boolean; rank: number | null; advice: { text: string; cta: "verify" | "lesson" | "claim" | "invite" | null } };
type ContestBoard = { contest: { status: "upcoming" | "live" | "ended"; endsAt: string }; me: ContestMe };

export const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4] ?? "th"}`;
export const CTA: Record<string, { href: string; label: string }> = {
  invite: { href: "/profile", label: "Invite a friend" }, lesson: { href: "/learn", label: "Take a lesson" },
  claim: { href: "/earn", label: "Claim today's G$" }, verify: { href: "/home", label: "Verify" },
};

/** One raised card in the slot: a 3D object, a bold line, a short line, and at most one action. */
function SlotCard({ art, title, line, children }: { art: ReactNode; title: ReactNode; line: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-[20px] bg-surface p-4 shadow-[inset_0_0_0_1.5px_var(--line),0_4px_0_var(--line)]">
      <div className="flex items-center gap-3">
        {art}
        <div className="min-w-0 flex-1"><p className="text-base font-bold text-ink">{title}</p><p className="text-[13px] leading-snug text-muted">{line}</p></div>
      </div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

/**
 * Under the Today card: one slot that rotates through the cards that apply right now (your stake challenge, the contest, practice with Joe
 * after today's lesson, new votes). It moves on every 4 seconds until touched, like the old Earn tiles; still under reduced motion.
 * Nothing applies, nothing shows. Every card is real data.
 */
export function HomeSlot({ today }: { today: Today }) {
  const api = useApi();
  const { data: me } = useMe();
  const verified = !!me?.verified;
  const cohorts = useQuery({ queryKey: ["cohorts"], queryFn: () => api<{ cohorts: Cohort[] }>("/api/cohorts/open"), enabled: verified, staleTime: 60_000 });
  const contest = useQuery({ queryKey: ["contest"], queryFn: () => api<ContestBoard>("/api/contest"), enabled: verified, staleTime: 60_000 });
  const vote = useVote();
  const now = Date.now() / 1000;

  const cards: { key: string; node: ReactNode }[] = [];

  const running = (cohorts.data?.cohorts ?? []).find((c) => !!c.mine && BigInt(c.mine.stake) > 0n && !c.settled && !c.voided && c.start <= now && now < c.end && c.progress);
  if (running?.progress) {
    const p = running.progress;
    cards.push({ key: "stake", node: (
      <SlotCard art={<Flame3D size={40} />} title={`Your challenge: day ${Math.min(p.completed + (today.todayDone ? 0 : 1), p.required.length)} of ${p.required.length}`}
        line={<><span className="font-mono tabular">{fmtGD(running.mine!.stake)} G$</span> staked. {today.todayDone ? "Today is done." : "Today's lesson keeps you in."}</>} />
    ) });
  }

  const c = contest.data;
  if (c && c.contest.status === "live" && c.me.verified && !c.me.qualified) {
    const daysLeft = Math.max(0, Math.ceil((Date.parse(c.contest.endsAt) - Date.now()) / 86_400_000));
    const cta = c.me.advice.cta ? CTA[c.me.advice.cta] : null;
    cards.push({ key: "contest", node: (
      <SlotCard art={<Trophy3D size={40} />} title={c.me.rank ? `Contest: you are ${ordinal(c.me.rank)}` : "Contest: not on the board yet"}
        line={`${daysLeft} ${daysLeft === 1 ? "day" : "days"} left. ${c.me.advice.text}`}>
        {cta && <Link href={cta.href} className={buttonClass({ variant: "outline", size: "sm" })}>{cta.label}</Link>}
      </SlotCard>
    ) });
  }

  if (today.todayDone) {
    const lang = langOf(today.course).english;
    cards.push({ key: "joe", node: (
      <SlotCard art={<Bubble3D size={40} />} title="Practise with Joe" line="Today's lesson is done. Try today's words in a real chat.">
        <Link href="/chat" className={buttonClass({ variant: "outline", size: "sm" })}>Chat in {lang}</Link>
      </SlotCard>
    ) });
  }

  // New votes, a top-up, or voting rights not switched on yet (the Vote tap switches them on first, then votes).
  const k = vote.ballot?.kind;
  if (verified && !vote.voted && (k === "none-to-add" || k === "top-up" || k === "needs-claim")) {
    cards.push({ key: "vote", node: (
      <SlotCard art={<Star3D size={40} />} title="You have new votes" line="Put your spare votes behind LearnIt on Flow State.">
        <Button variant="outline" size="sm" onClick={() => void vote.onVote()} loading={vote.isPending || vote.claiming}>Vote</Button>
      </SlotCard>
    ) });
  }

  return <Rotator cards={cards} />;
}

function Rotator({ cards }: { cards: { key: string; node: ReactNode }[] }) {
  const reduce = useReducedMotion();
  const list = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  const atRef = useRef(0);
  const touched = useRef(false);
  const stop = () => { touched.current = true; };
  const go = (i: number) => {
    const el = list.current, tile = el?.children[i] as HTMLElement | undefined;
    if (!el || !tile) return;
    el.scrollTo({ left: tile.offsetLeft - (el.children[0] as HTMLElement).offsetLeft, behavior: reduce ? "auto" : "smooth" });
    atRef.current = i; setAt(i);
  };
  const onScroll = () => {
    const el = list.current; if (!el || el.children.length < 2) return;
    const i = Math.max(0, Math.min(cards.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
    atRef.current = i; setAt(i);
  };
  useEffect(() => {
    if (reduce || cards.length < 2) return;
    const id = setInterval(() => { if (!touched.current) go((atRef.current + 1) % cards.length); }, 4000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, cards.length]);
  // Each card keeps its own height: the slot grows or shrinks to the card on show, instead of every card stretching to the tallest.
  const [h, setH] = useState<number | null>(null);
  useEffect(() => {
    const li = list.current?.children[at] as HTMLElement | undefined;
    if (!li) return;
    const measure = () => setH(li.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(li);
    return () => ro.disconnect();
  }, [at, cards.length]);
  if (!cards.length) return null;
  return (
    <section aria-label="For you" aria-roledescription="carousel" className="w-full min-w-0 max-w-full">
      <ul ref={list} onScroll={onScroll} onPointerDown={stop} onTouchStart={stop} onWheel={stop} onFocus={stop}
        style={h !== null ? { height: h + 6 } : undefined}
        className="flex w-full min-w-0 snap-x snap-mandatory items-start gap-3 overflow-x-auto overflow-y-hidden pb-1.5 transition-[height] duration-300 ease-out motion-reduce:transition-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {cards.map((c) => <li key={c.key} className="w-full min-w-0 shrink-0 basis-full snap-start">{c.node}</li>)}
      </ul>
      {cards.length > 1 && (
        <div className="mt-2.5 flex justify-center gap-1.5">
          {cards.map((c, i) => (
            <button key={c.key} type="button" onClick={() => { stop(); go(i); }} aria-label={`Show card ${i + 1} of ${cards.length}`} aria-current={i === at}
              className={cn("h-[7px] rounded-full transition-all duration-200", i === at ? "w-5 bg-ink" : "w-[7px] bg-line-strong")} />
          ))}
        </div>
      )}
    </section>
  );
}
