"use client";
import { useEffect, useState } from "react";
import { BadgeCheck, Check, ChevronDown, Copy, Lock, Pencil } from "@/components/icons";
import { short } from "@learnit/backend/format";
import { Book3D, Flame3D, Star3D, Trophy3D } from "@/components/art/Objects";
import { useMe } from "@/lib/useMe";
import { useToday } from "@/lib/useToday";
import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { EditProfileSheet } from "@/components/EditProfileSheet";
import { InviteCard } from "@/components/InviteCard";
import { VoteStatus } from "@/components/VoteCard";
import { ProfileSkeleton, Sk } from "@/components/Skeletons";
import { useAuthGate } from "@/components/useAuthGate";
import { Button, Progress } from "@/components/ui";
import { BalanceList } from "@/components/BalanceList";
import type { PathUnit } from "@/components/LearnPath";
import { cn } from "@/lib/cn";

const pct = (done: number, total: number) => (total ? done / total : 0);

/** Identity and progress, nothing else. Account settings live in Settings. */
export default function Profile() {
  const ok = useAuthGate();
  const { data: me } = useMe();
  const { data: t } = useToday();
  const [editing, setEditing] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!updated) return; const id = setTimeout(() => setUpdated(false), 4000); return () => clearTimeout(id); }, [updated]);

  async function copyWallet() {
    try { await navigator.clipboard.writeText(me!.wallet); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the address is on screen, so it can be copied by hand */ }
  }

  if (!ok || !me) return <ProfileSkeleton />;
  const name = me.displayName || (me.username ? `@${me.username}` : "Your profile");

  const done = t?.units.reduce((s, u) => s + u.done, 0) ?? 0;
  const total = t?.units.reduce((s, u) => s + u.total, 0) ?? 0;
  const unitsDone = t?.units.filter((u) => u.checkpoint.state === "passed").length ?? 0;
  const current = t?.units.find((u) => u.n === t.currentUnit);
  const next = t?.units.find((u) => u.n === (t?.currentUnit ?? 0) + 1);
  const others = t?.units.filter((u) => u !== current && u !== next) ?? [];
  const overall = Math.round(pct(done, total) * 100);



  return (
    <AppShell>
      <div className="mx-auto grid max-w-xl gap-10">
        {/* Identity: centered, straight on the page */}
        <header className="text-center">
          <div className="relative mx-auto w-fit">
            <Avatar src={me.avatarUrl} name={name} size={92} />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
            <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">{name}</h1>
            {me.verified && <span title="GoodDollar verified" className="inline-flex text-sage-600"><BadgeCheck size={22} aria-label="GoodDollar verified" role="img" /></span>}
          </div>
          {me.username && me.displayName && <p className="text-sm text-muted">@{me.username}</p>}
          <button type="button" onClick={() => void copyWallet()} aria-label={copied ? "Wallet address copied" : `Copy wallet address ${me.wallet}`}
            className="mx-auto mt-3 inline-flex h-9 items-center gap-2 rounded-full bg-surface px-3.5 text-[13px] font-semibold text-ink-2 shadow-[inset_0_0_0_1.5px_var(--line-strong),0_3px_0_var(--raise)] transition active:translate-y-[2px] active:shadow-[inset_0_0_0_1.5px_var(--line-strong),0_1px_0_var(--raise)] motion-reduce:active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink">
            <span className="font-mono">{short(me.wallet)}</span>
            {copied ? <><Check size={15} aria-hidden className="text-sage-700" /><span className="text-sage-700">Copied</span></> : <Copy size={15} aria-hidden />}
          </button>
          <span role="status" aria-live="polite" className="sr-only">{copied ? "Wallet address copied" : ""}</span>
          {me.bio && <p className="mx-auto mt-2 max-w-[34ch] text-pretty text-[15px] leading-relaxed text-ink-2">{me.bio}</p>}
          <Button variant="outline" size="sm" icon={Pencil} onClick={() => setEditing(true)} className="mt-4">Edit profile</Button>
          <p role="status" aria-live="polite" className={cn("mt-3 flex items-center justify-center gap-1.5 text-sm font-medium text-sage-700", !updated && "sr-only")}>{updated && <><Check size={16} aria-hidden /> Profile updated.</>}</p>
        </header>

        {/* Statistics: four real numbers, each with a small 3D object. No boxes: space does the grouping. */}
        <section aria-labelledby="stats">
          <h2 id="stats" className="mb-4 text-[13px] font-semibold text-muted">Statistics</h2>
          {t ? (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-6">
              {[
                { art: <Flame3D size={44} />, v: t.streak, k: "Day streak" },
                { art: <Star3D size={44} />, v: t.longestStreak ?? t.streak, k: "Longest streak" },
                { art: <Book3D size={44} />, v: done, k: "Lessons passed" },
                { art: <Trophy3D size={44} />, v: unitsDone, k: "Units done" },
              ].map(({ art, v, k }) => (
                <div key={k} className="flex items-center gap-3">
                  {art}
                  <div><dd className="tabular font-mono text-2xl font-semibold leading-none text-ink">{v}</dd><dt className="mt-1 text-[13px] text-muted">{k}</dt></div>
                </div>
              ))}
            </dl>
          ) : <div className="grid grid-cols-2 gap-6">{[0, 1, 2, 3].map((i) => <Sk key={i} className="h-11 w-full rounded-input" />)}</div>}
          {t && t.freezesRemaining > 0 && <p className="mt-4 text-sm text-muted">{t.freezesRemaining} streak {t.freezesRemaining === 1 ? "freeze" : "freezes"} banked. One covers a missed day.</p>}
        </section>

        {/* Course progress as a timeline: the unit you are in, the next one, and the rest on request */}
        <section>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-[13px] font-semibold text-muted">Course</h2>
            <p className="tabular text-sm text-muted">{t ? `${done} of ${total} lessons` : " "}</p>
          </div>
          <Progress className="mb-5 mt-3 h-1.5" value={pct(done, total)} label={`${overall}% of the course complete`} />
          {t ? (
            <ol className="grid">
              {[current, next, ...(showAll ? others : [])].filter((u): u is PathUnit => !!u).sort((x, y) => x.n - y.n).map((u, i, all) => <UnitRow key={u.n} u={u} t={t} last={i === all.length - 1} />)}
            </ol>
          ) : <div className="grid gap-4">{[0, 1].map((i) => <Sk key={i} className="h-12 w-full rounded-input" />)}</div>}
          {t && others.length > 0 && (
            <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}
              className="mt-1 inline-flex items-center gap-1.5 rounded text-sm font-medium text-ink-2 transition-colors duration-100 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15">
              {showAll ? "Hide units" : `View all ${t.units.length} units`}
              <ChevronDown size={16} aria-hidden className={cn("transition-transform duration-200", showAll && "rotate-180")} />
            </button>
          )}
        </section>

        <BalanceList />
        {me.verified && <VoteStatus />}
        <InviteCard />
      </div>

      <EditProfileSheet open={editing} onClose={() => setEditing(false)} onSaved={() => setUpdated(true)} />
    </AppShell>
  );
}

/** One unit on the timeline: a dot joined to the next by a line, its title and bar. A locked unit says what unlocks it. */
function UnitRow({ u, t, last }: { u: PathUnit; t: NonNullable<ReturnType<typeof useToday>["data"]>; last: boolean }) {
  const locked = u.lessons[0].state === "locked";
  const complete = u.checkpoint.state === "passed";
  const here = u.n === t.currentUnit;
  return (
    <li className={cn("relative flex items-start gap-3.5", !last && "pb-5")}>
      {!last && <span aria-hidden className="absolute bottom-0 left-[13px] top-8 w-0.5 bg-line" />}
      <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold", complete ? "bg-sage-600 text-white" : here ? "bg-ink text-white" : "bg-sunken text-muted shadow-inset-line")}>
        {complete ? <Check size={14} strokeWidth={3} aria-label="Complete" /> : locked ? <Lock size={13} aria-label="Locked" /> : u.n}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className={cn("truncate text-sm font-semibold", locked ? "text-muted" : "text-ink")}>Unit {u.n}: {u.title}</p>
          {!locked && <span className="tabular shrink-0 text-xs text-muted">{u.done}/{u.total}</span>}
        </div>
        {locked
          ? <p className="text-sm text-muted">Finish Unit {u.n - 1} to unlock</p>
          : here && <Progress className="mt-2 h-1.5" value={u.done / u.total} label={`Unit ${u.n} progress`} />}
      </div>
    </li>
  );
}
