"use client";
import { Medal3D, Trophy3D } from "@/components/art/Objects";
import { Fragment, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Check, Trophy, Users } from "@/components/icons";
import { useApi } from "@/lib/useApi";
import { useMe } from "@/lib/useMe";
import { AppShell } from "@/components/AppShell";
import { LearnerAvatar } from "@/components/Avatar";
import { useAuthGate } from "@/components/useAuthGate";
import { ButtonLink, Card, EmptyState, Notice, PageHeader } from "@/components/ui";
import { Sk } from "@/components/ui/Sk";
import { cn } from "@/lib/cn";

type Tab = "contest" | "all";
type Row = { you: boolean; wallet: string; name: string; avatarUrl: string | null; course?: string; points: number; rank: number };
type ContestRow = { you: boolean; name: string; avatarUrl: string | null; course?: string; points: number; qualified: boolean; rank: number; prize: number | null };
type Progress = { days: number; claimDays: number; referrals: number };
type Advice = { kind: "next" | "qualified" | "out"; text: string; cta: "verify" | "lesson" | "claim" | "invite" | null };
type ContestBoard = {
  contest: { index: number; start: string; end: string; endsAt: string; status: "upcoming" | "live" | "ended"; today: string; dates: string[] };
  prizeG: number; prizeRanks: number; entered: number; qualified: number; need: Progress; rows: ContestRow[];
  me: { verified: boolean; points: number; progress: Progress; qualified: boolean; rank: number | null; prize: number | null; advice: Advice };
};
type AllBoard = { scope: "all"; rows: Row[]; you: { rank: number; points: number } | null; ahead: { name: string; points: number } | null; page: number; pages: number; total: number };

// Gold, silver and bronze, softened to sit with the rest of the palette.

/** "3 days" until the last day, then "5 hours" so the last day does not read as "1 day". */
function timeLeft(endsAt: string) {
  const ms = Math.max(0, new Date(endsAt).getTime() - Date.now());
  const hours = Math.ceil(ms / 3600_000);
  if (hours <= 24) return { n: Math.max(1, hours), unit: hours === 1 ? "hour" : "hours" };
  const days = Math.ceil(ms / 86400_000);
  return { n: days, unit: days === 1 ? "day" : "days" };
}

const pts = (n: number) => n.toLocaleString("en");
/** The link to the public rules page, so the points are explained once and the header stays short. */
const RulesLink = ({ children }: { children: React.ReactNode }) => <Link href="/contest" className="font-medium text-sage-700 underline underline-offset-4">{children}</Link>;

const word = (n: number) => (n === 1 ? "point" : "points");

/** One line of direction: how far to the next rank, or how far you lead. */
function nudgeFor(rows: Row[], me: Row | undefined) {
  if (!me) return null;
  const ahead = me.rank > 1 ? rows.find((r) => r.rank === me.rank - 1) : null;
  if (ahead) { const gap = Math.max(1, ahead.points - me.points + 1); return `${pts(gap)} ${word(gap)} to pass ${ahead.name}`; }
  const behind = me.rank === 1 ? rows.find((r) => r.rank === 2) : null;
  if (behind) return me.points > behind.points ? `You lead by ${pts(me.points - behind.points)} ${word(me.points - behind.points)}` : "Level with second place";
  return null;
}

function RankRow({ r, bonusLine = false }: { r: Row; bonusLine?: boolean }) {
  return (
    <li className={cn("flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5", r.you && "sticky bottom-[5.5rem] top-14 z-10 border-y border-sage-100 bg-sage-50 shadow-[inset_3px_0_0_var(--sage-600)] lg:bottom-0 lg:top-0", bonusLine && r.rank === 3 && "border-b-2 border-line-strong")}>
      {r.rank <= 3 ? <Medal3D rank={r.rank as 1 | 2 | 3} size={30} className="shrink-0" /> : <span className="tabular grid h-7 min-w-7 shrink-0 place-items-center rounded-full px-1 text-sm font-semibold text-muted">{r.rank}</span>}
      <LearnerAvatar src={r.avatarUrl} name={r.name} course={r.course} size={32} />
      <span className={cn("min-w-0 flex-1 truncate text-[15px] text-ink", r.you ? "font-semibold" : "font-medium")}>{r.name}{r.you && <span className="sr-only"> (you)</span>}{bonusLine && r.rank === 3 && <span className="sr-only">. Top 3 share the bonus.</span>}</span>
      <span className="tabular shrink-0 text-right text-sm font-semibold text-ink">{pts(r.points)}<span className="sr-only"> points</span></span>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the leaderboard" role="status" className="mt-6 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-3.5">
          <Sk className="h-7 w-7 rounded-full" /><Sk className="h-8 w-8 rounded-full" /><Sk className={cn("h-4 rounded", i % 2 ? "w-28" : "w-36")} /><Sk className="ml-auto h-4 w-12" />
        </div>
      ))}
    </div>
  );
}

export default function Leaderboard() {
  const ok = useAuthGate();
  const api = useApi();
  const { data: me } = useMe();
  // The tab lives in the address (?tab=all) so a link or a refresh keeps it. The server never renders the lists, so this cannot mismatch.
  const [tab, setTab] = useState<Tab>(() => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") === "all" ? "all" : "contest"));
  const contest = useQuery({ queryKey: ["contest"], queryFn: () => api<ContestBoard>("/api/contest"), enabled: ok && tab === "contest", staleTime: 30_000 });
  const [page, setPage] = useState(1);
  const all = useQuery({ queryKey: ["leaderboard", "all", page], queryFn: () => api<AllBoard>(`/api/leaderboard?scope=all&page=${page}`), enabled: ok && tab === "all", staleTime: 30_000, placeholderData: (prev) => prev });

  function pick(t: Tab) {
    setTab(t);
    window.history.replaceState(null, "", t === "all" ? "?tab=all" : window.location.pathname);
  }

  const switcher = (
    <div role="group" aria-label="Leaderboard period" className="flex w-full rounded-btn bg-sunken p-1 ring-1 ring-inset ring-line sm:inline-flex sm:w-auto">
      {([["contest", "Contest", CalendarDays], ["all", "Overall", Trophy]] as const).map(([t, label, Icon]) => (
        <button key={t} type="button" aria-pressed={tab === t} onClick={() => pick(t)}
          className={cn("inline-flex flex-1 items-center justify-center gap-2 rounded-[9px] px-4 py-2.5 text-sm font-medium transition duration-200 sm:flex-none sm:py-2",
            tab === t ? "bg-surface font-bold text-ink shadow-[0_3px_0_var(--raise)] ring-1 ring-line" : "text-muted hover:text-ink")}>
          <Icon size={16} strokeWidth={2} aria-hidden />{label}
        </button>
      ))}
    </div>
  );

  const header = (
    <PageHeader title="Leaderboard" action={switcher}
      description={tab === "contest"
        ? <>To win, do all three: a lesson on at least 7 days, a UBI claim on at least 3 days, and at least 1 friend. Ranked by points. <RulesLink>How points work</RulesLink></>
        : <>Up to 5 points for each lesson, 1 for each daily UBI claim, 8 for each friend who counts. <RulesLink>Full rules</RulesLink></>} />
  );

  return (
    <AppShell width="narrow">
      {header}
      {tab === "contest" ? <Contest data={contest.data} /> : <AllTime data={all.data} onPage={setPage} who={{ name: me?.displayName || me?.username || "You", avatarUrl: me?.avatarUrl ?? null, course: me?.course }} />}
    </AppShell>
  );
}

/** Prizes read short: 60000 is "60k G$", 1500 is "1.5k G$". Under a thousand stays in full. */
const gd = (n: number) => {
  if (Math.abs(n) < 1000) return `${n.toLocaleString("en")} G$`;
  const k = Math.round(n / 100) / 10; // one decimal of a thousand
  return `${Number.isInteger(k) ? k : k.toFixed(1)}k G$`;
};

/** One row of the contest, as a fine ledger line: rank, name, the money on course for the top 10 who qualify, points. Everyone is ranked by points. */
function ContestRowItem({ r }: { r: ContestRow }) {
  return (
    <li className={cn("flex items-center gap-3 px-4 py-2.5 sm:px-5", r.you && "bg-sage-50 shadow-[inset_2px_0_0_var(--sage-600)]")}>
      {r.rank <= 3 ? <Medal3D rank={r.rank as 1 | 2 | 3} size={30} className="shrink-0" /> : <span className="tabular grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full text-[12px] font-semibold text-muted">{r.rank}</span>}
      <LearnerAvatar src={r.avatarUrl} name={r.name} course={r.course} size={28} />
      <span className={cn("min-w-0 flex-1 truncate text-sm text-ink", r.you ? "font-semibold" : "font-medium")}>{r.you ? "You" : r.name}</span>
      {r.prize !== null && <span className="tabular shrink-0 rounded-full bg-sage-50 px-2 py-0.5 text-[11px] font-bold text-sage-700 shadow-[0_2px_0_var(--sage-100)]">{gd(r.prize)}</span>}
      <span className="tabular w-10 shrink-0 text-right text-sm font-semibold text-ink">{pts(r.points)}<span className="sr-only"> points</span></span>
    </li>
  );
}

/** The one button under the next-step line: lessons are on Learn, the daily claim on Rewards, invites on Profile, verifying on Home. */
const CTA: Record<NonNullable<Advice["cta"]>, { label: string; href: string }> = {
  lesson: { label: "Start a lesson", href: "/learn" },
  claim: { label: "Claim your G$", href: "/earn" },
  invite: { label: "Invite a friend", href: "/profile" },
  verify: { label: "Verify now", href: "/home" },
};
const ADVICE_TITLE: Record<Advice["kind"], string> = { next: "Next step", qualified: "You qualify", out: "Out of reach" };

/** One thing a prize needs, as a small bar with how far along you are. A tick once it is done. */
function Bar({ label, n, total }: { label: string; n: number; total: number }) {
  const done = n >= total;
  return (
    <li className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 text-[13px] text-ink-2">
      <span>{label}</span>
      <span className="h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
        <span className={cn("block h-full rounded-full", done ? "bg-sage-600" : "bg-sage-500")} style={{ width: `${Math.min(100, Math.round((n / total) * 100))}%` }} />
      </span>
      <span className={cn("tabular inline-flex min-w-8 items-center justify-end gap-1 font-medium", done ? "text-sage-700" : "text-ink")}>
        {done && <Check size={12} strokeWidth={3} aria-hidden />}{n}/{total}<span className="sr-only">{done ? ", done" : ""}</span>
      </span>
    </li>
  );
}

/** The board is the top 3 and the people just above and below you. "Show the full board" opens the rest. */
function neighbours(rows: ContestRow[], myRank: number | null, full: boolean) {
  if (full) return rows;
  if (myRank === null) return rows.filter((r) => r.rank <= 10);
  return rows.filter((r) => r.rank <= 3 || Math.abs(r.rank - myRank) <= 2);
}

function Contest({ data }: { data: ContestBoard | undefined }) {
  const [full, setFull] = useState(false);
  if (!data) return <ListSkeleton />;
  const { contest, me, need } = data;
  const startsIn = Math.max(1, Math.round((Date.parse(`${contest.start}T00:00:00Z`) - Date.parse(`${contest.today}T00:00:00Z`)) / 86400_000));
  if (contest.status === "upcoming") {
    return (
      <Card className="mt-8 p-5 sm:p-6">
        <p className="text-[13px] font-medium text-muted">Next contest</p>
        <p className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-ink">Starts in {startsIn} day{startsIn === 1 ? "" : "s"}</p>
        <p className="mt-2 text-sm text-ink-2">The top {data.prizeRanks} who do all three share {gd(data.prizeG)}.</p>
        {!me.verified && <Notice tone="info" className="mt-4" title="Verify to enter">Only verified people can win. A quick GoodDollar face check takes a minute.</Notice>}
      </Card>
    );
  }
  if (contest.status === "ended") {
    return (
      <Card className="mt-8 p-5 sm:p-6">
        <p className="text-[13px] font-medium text-muted">Contest</p>
        <p className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-ink">The last contest has ended</p>
        <p className="mt-2 text-sm text-ink-2">A new contest is coming soon. Contest points start again from 0. Your Overall points stay.</p>
      </Card>
    );
  }
  const left = timeLeft(contest.endsAt);
  const a = me.advice;
  const hasRank = me.verified && me.rank !== null;
  const rankText = hasRank ? `#${me.rank}` : me.verified ? "Not ranked" : "Not entered";
  const visible = neighbours(data.rows, me.rank, full);
  const canExpand = full || visible.length < data.rows.length;
  return (
    <>
      <Card className="mt-8 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 items-center gap-3"><Trophy3D size={52} />
          <p className={cn("tabular min-w-0 whitespace-nowrap font-semibold leading-none tracking-[-0.03em] text-ink", hasRank ? "text-[2rem] sm:text-[2.5rem]" : "text-xl sm:text-[2rem]")}>
            {rankText}{hasRank && <span className="text-sm font-medium tracking-normal text-muted"> of {data.entered}</span>}
          </p></div>
          <p aria-label={`Ends in ${left.n} ${left.unit}`} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-sunken px-3 py-1.5 text-sm font-semibold text-ink"><CalendarDays size={18} strokeWidth={1.75} aria-hidden /><span className="tabular">{left.n}</span> {left.unit} left</p>
        </div>
        <div className={cn("mt-4 rounded-card border p-4", a.kind === "out" || !me.verified ? "border-line bg-sunken" : "border-sage-100 bg-sage-50")}>
          <p className={cn("text-[13px] font-semibold", a.kind === "out" || !me.verified ? "text-muted" : "text-sage-700")}>{ADVICE_TITLE[a.kind]}</p>
          {me.prize !== null && <p className="mt-1 text-[15px] font-semibold text-ink">On course for {gd(me.prize)}</p>}
          <p className={cn("text-[15px] text-ink", me.prize !== null ? "mt-0.5 font-normal text-ink-2" : "mt-1 font-semibold")}>{a.text}</p>
          {a.cta && <ButtonLink href={CTA[a.cta].href} size="md" className="mt-3">{CTA[a.cta].label}</ButtonLink>}
        </div>
        {me.verified && (
          <ul className="mt-4 grid gap-2" aria-label="What you need to win a prize">
            <Bar label="Lesson days" n={me.progress.days} total={need.days} />
            <Bar label="Claim days" n={me.progress.claimDays} total={need.claimDays} />
            {need.referrals > 0 && <Bar label="Friends" n={me.progress.referrals} total={need.referrals} />}
          </ul>
        )}
        {me.verified && need.referrals > 0 && me.progress.referrals < need.referrals && <p className="mt-2 text-xs text-muted">A friend counts once they verify, claim and take a lesson.</p>}
        <p className="mt-4 text-xs text-muted">{gd(data.prizeG)} shared by the top {data.prizeRanks}, paid after the contest ends.</p>
      </Card>

      {data.rows.length === 0 ? (
        <EmptyState icon={Users} title="Nobody is in yet" className="mt-6" action={<ButtonLink href="/learn">Start a lesson</ButtonLink>}>Pass a lesson today to be first on the board.</EmptyState>
      ) : (
        <ul className="mt-5 divide-y divide-line/70 overflow-clip rounded-card border border-line bg-surface">
          {visible.map((r, i) => (
            <Fragment key={r.rank}>
              {i > 0 && visible[i - 1].rank + 1 !== r.rank && <li aria-hidden className="py-1 text-center text-xs tracking-[0.3em] text-muted">· · ·</li>}
              <ContestRowItem r={r} />
            </Fragment>
          ))}
        </ul>
      )}
      {canExpand && (
        <button onClick={() => setFull((f) => !f)} className="mt-3 w-full rounded-card border border-line-strong bg-surface py-2.5 text-[13px] font-semibold text-ink-2 transition hover:border-ink/30">{full ? "Show fewer" : "Show the full board"}</button>
      )}
    </>
  );
}

function AllTime({ data, who, onPage }: { data: AllBoard | undefined; onPage: (n: number) => void; who: { name: string; avatarUrl: string | null; course?: string } }) {
  if (!data) return <ListSkeleton />;
  if (data.rows.length === 0) {
    return (
      <EmptyState icon={Trophy} title="No points yet" className="mt-8" action={<ButtonLink href="/learn">Start a lesson</ButtonLink>}>
        Finish a lesson to appear here.
      </EmptyState>
    );
  }
  const inList = data.rows.find((r) => r.you);
  const mine = data.you;
  const gap = data.ahead && mine ? Math.max(1, data.ahead.points - mine.points + 1) : 0;
  const nudge = data.ahead && mine ? `${pts(gap)} ${word(gap)} to pass ${data.ahead.name}` : mine?.rank === 1 ? "You are first" : null;
  return (
    <>
      <Card className="mt-8 p-5 sm:p-6">
        {mine ? (
          <>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-muted">Your rank</p>
                <p className="tabular mt-1.5 whitespace-nowrap text-[2rem] font-semibold leading-none tracking-[-0.03em] text-ink sm:text-[2.5rem]">#{pts(mine.rank)}</p>
              </div>
              <p className="shrink-0 text-right text-[13px] font-medium text-muted">Points<span className="tabular mt-1.5 block text-base font-semibold text-ink">{pts(mine.points)}</span></p>
            </div>
            {nudge && <p className="mt-4 border-t border-line pt-3 text-sm font-medium text-sage-700">{nudge}</p>}
          </>
        ) : (
          <p className="text-sm text-ink-2">You have no points yet. Finish a lesson to join the board.</p>
        )}
      </Card>

      <Card className="mt-6 overflow-clip">
        <ol className="divide-y divide-line">{data.rows.map((r) => <RankRow key={r.wallet + r.rank} r={r} />)}</ol>
      </Card>

      {data.pages > 1 && (
        <nav aria-label="Leaderboard pages" className="mt-4 flex items-center justify-between gap-3">
          <button type="button" onClick={() => onPage(data.page - 1)} disabled={data.page <= 1} className="rounded-btn px-3 py-2 text-sm font-medium text-ink ring-1 ring-line disabled:opacity-40">Previous</button>
          <span className="tabular text-sm text-muted" aria-live="polite">Page {data.page} of {data.pages}</span>
          <button type="button" onClick={() => onPage(data.page + 1)} disabled={data.page >= data.pages} className="rounded-btn px-3 py-2 text-sm font-medium text-ink ring-1 ring-line disabled:opacity-40">Next</button>
        </nav>
      )}

      {/* Not on this page: show where you stand, so the board is never a list you cannot find yourself on. */}
      {!inList && data.you && (
        <Card className="mt-3 overflow-clip">
          <ol><RankRow r={{ you: true, wallet: "you", name: who.name, avatarUrl: who.avatarUrl, course: who.course, points: data.you.points, rank: data.you.rank }} /></ol>
        </Card>
      )}
    </>
  );
}
