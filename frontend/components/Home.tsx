"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useApi } from "@/lib/useApi";
import { useMe } from "@/lib/useMe";
import { useToday, type Today } from "@/lib/useToday";
import { AppShell } from "./AppShell";
import { UnitPicture } from "./art/UnitPictures";
import { VerifyCard } from "./VerifyCard";
import { ClaimStrip } from "./ClaimCard";
import { HomeSlot } from "./HomeSlot";
import { GasCard } from "./GasCard";
import { WelcomeCard } from "./WelcomeCard";
import { InstallPrompt } from "./InstallPrompt";
import { ReminderPrompt } from "./ReminderPrompt";
import { VotePrompt } from "./VotePrompt";
import { FreezeNotice } from "./FreezeNotice";
import { StatusChips } from "./StatusChips";
import { fmtWait, useProjectedLives, useSecondsUntil } from "./Lives";
import { Sk } from "./Skeletons";
import { Card, Notice } from "./ui";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/**
 * The signed-in dashboard. One job: do today's lesson. One hero card for that, then the daily G$, then Earn, then Tips.
 */
export function Home() {
  const { data: me, isLoading, error } = useMe();
  const api = useApi();
  const today = useToday();
  useEffect(() => {
    // Streak days follow the learner's own timezone.
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (me && tz && me.timezone !== tz) api("/api/me", { method: "PATCH", body: JSON.stringify({ timezone: tz }) }).catch(() => {});
  }, [me, api]);

  const first = me?.displayName?.split(" ")[0] || (me?.username ? `@${me.username}` : null);
  const t = today.data;

  return (
    <AppShell>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <header className="flex flex-col gap-1">
          {me ? <h1 className="font-display text-display-md tracking-[-0.02em] text-ink sm:text-[2rem]">{greeting()}{first ? `, ${first}` : ""}</h1> : <Sk className="mt-1 h-9 w-64 rounded-lg" />}
          <p className="text-[15px] text-muted">
            {!t ? " " : t.todayDone ? "Done for today." : t.streak > 0 ? "Do 1 lesson to keep your streak." : "A lesson takes about 10 minutes."}
          </p>
          <div className="mt-2">{t ? <StatusChips streak={t.streak} todayDone={t.todayDone} freezes={t.freezesRemaining} lives={t.lives} /> : <Sk className="h-11 w-60 rounded-full" />}</div>
        </header>

        <FreezeNotice />

        {error && <Notice tone="danger" title="We could not load your account">Check your connection, then refresh the page.</Notice>}

        {/* Two columns from the lg breakpoint: the lesson and earning on the left, the card and quick actions in a narrow rail on the right.
            On a phone the columns dissolve (contents) and `order` stacks the blocks: lesson, banners, daily claim, vote, earn, invite, prompts. */}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-7">
          <div className="grid min-w-0 gap-6 max-lg:contents">
            <div className="min-w-0 max-lg:order-1">{t && me ? <ContinueCard t={t} verified={me.verified} /> : <ContinueSkeleton />}</div>
            {t && me && <div className="min-w-0 empty:hidden max-lg:order-4"><HomeSlot today={t} /></div>}
            {me && <div className="grid gap-6 empty:hidden max-lg:order-7"><InstallPrompt /><ReminderPrompt enabled={!!t && t.units.some((u) => u.done > 0)} /></div>}
          </div>

          <div className="grid content-start gap-4 max-lg:contents">
            {isLoading && <Sk className="aspect-[1.75/1] w-full max-w-[400px] rounded-[20px] max-lg:order-3" />}
            {/* The CELO banner (only at zero) sits above the daily claim */}
            {me && me.verified && <div className="empty:hidden max-lg:order-2"><GasCard /></div>}
            {me && <div className="min-w-0 empty:hidden max-lg:order-3">{me.verified ? <ClaimStrip /> : <VerifyCard />}</div>}
            {me && me.verified && <div className="empty:hidden max-lg:order-3"><WelcomeCard /></div>}
          </div>
        </div>
      </div>
      {me && <VotePrompt />}
    </AppShell>
  );
}

function ContinueCard({ t, verified }: { t: Today; verified: boolean }) {
  const freeLeft = verified ? 0 : Math.max(0, t.freeLessons - t.lessonsDone); // free lessons left before the face check
  const canLearn = verified || freeLeft > 0;
  const unit = t.units.find((u) => u.n === t.currentUnit) ?? t.units[0];
  const lives = useProjectedLives(t.lives) ?? t.lives;
  const wait = useSecondsUntil(lives.nextAt);
  const allDone = !t.nextLessonId && unit?.checkpoint.state !== "next";
  const href = t.nextLessonId ? `/learn/${t.nextLessonId}` : unit?.checkpoint.state === "next" ? `/learn/${unit.checkpoint.id}` : "/learn";
  const nextTitle = unit?.lessons.find((l) => l.id === t.nextLessonId)?.title ?? (unit?.checkpoint.state === "next" ? `Unit ${unit.n} checkpoint` : null);
  if (!unit) return null;
  const nextIndex = unit.lessons.findIndex((l) => l.id === t.nextLessonId);
  const line = nextIndex >= 0 ? `Lesson ${nextIndex + 1} of ${unit.lessons.length}, about 10 minutes` : `Unit ${unit.n}: ${unit.title}`;
  const go = "inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-btn bg-white px-6 text-base font-bold text-[#1f6e39] shadow-[0_4px_0_#b8d9c2] transition-[transform,box-shadow] duration-100 hover:bg-white/95 active:translate-y-[3px] active:shadow-[0_1px_0_#b8d9c2] motion-reduce:active:translate-y-0 focus-visible:outline-white sm:w-auto sm:min-w-[17.5rem]";
  // Today's lesson, the one thing to do on Home: a raised green card (the 3D "Today" card), white button, a small 3D book.
  return (
    <section aria-labelledby="today-title" className="relative rounded-[28px] bg-action p-5 text-white shadow-[0_6px_0_var(--action-edge),0_18px_30px_-14px_rgb(15_23_42/0.18)] sm:p-7">
      <UnitPicture unit={unit.n} size={76} className="pointer-events-none absolute right-4 top-3.5 sm:right-6 sm:top-5" />
      <p className="text-[13px] font-semibold tracking-[0.02em] text-white/95">Today{t.todayDone ? ", done" : ""}</p>
      <h2 id="today-title" className="mt-1 max-w-[13rem] text-balance font-display text-[26px] font-semibold leading-tight sm:max-w-md sm:text-[34px]">{nextTitle ?? unit.title}</h2>
      <p className="mt-1.5 text-[15px] text-white/95">{line}</p>
      <div className="mt-4 flex max-w-xl items-center gap-2.5">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/30" role="progressbar" aria-label={`Unit ${unit.n} progress`} aria-valuemin={0} aria-valuemax={unit.total} aria-valuenow={unit.done}>
          <div className="h-full rounded-full bg-white" style={{ width: `${Math.round((unit.done / unit.total) * 100)}%` }} />
        </div>
        <span className="tabular text-[13px] font-semibold">{unit.done} of {unit.total} lessons</span>
      </div>
      <div className="mt-5">
        {!canLearn
          ? <p className="text-[15px] text-white/95">You have used your free lessons. Verify with GoodDollar to keep learning and earn G$.</p>
          : lives.lives === 0
          ? <p className="text-[15px] text-white/95">Out of lives. Next in <span className="tabular font-semibold">{fmtWait(wait)}</span>.</p>
          : allDone
          ? <Link href="/learn" className={go}>Review your path</Link>
          : <Link href={href} className={go}>{unit.done === 0 && t.currentUnit === 1 ? "Start first lesson" : "Start lesson"}</Link>}
      </div>
    </section>
  );
}

function ContinueSkeleton() {
  return (
    <Card className="p-5 sm:p-6" aria-hidden>
      <Sk className="h-5 w-48 rounded" />
      <Sk className="mt-4 h-8 w-3/5 rounded-lg" />
      <Sk className="mt-3 h-4 w-4/5 rounded" />
      <Sk className="mt-6 h-2 w-full max-w-md rounded-full" />
      <Sk className="mt-6 h-[52px] w-48 rounded-btn" />
    </Card>
  );
}
