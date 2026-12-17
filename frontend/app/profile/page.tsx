"use client";
import { useEffect, useState } from "react";
import { BadgeCheck, Check, ChevronDown, Flame, Lock, Pencil, Snowflake } from "@/components/icons";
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
  useEffect(() => { if (!updated) return; const id = setTimeout(() => setUpdated(false), 4000); return () => clearTimeout(id); }, [updated]);

  if (!ok || !me) return <ProfileSkeleton />;
  const name = me.displayName || (me.username ? `@${me.username}` : "Your profile");

  const done = t?.units.reduce((s, u) => s + u.done, 0) ?? 0;
  const total = t?.units.reduce((s, u) => s + u.total, 0) ?? 0;
  const unitsDone = t?.units.filter((u) => u.checkpoint.state === "passed").length ?? 0;
  const current = t?.units.find((u) => u.n === t.currentUnit);
  const next = t?.units.find((u) => u.n === (t?.currentUnit ?? 0) + 1);
  const others = t?.units.filter((u) => u !== current && u !== next) ?? [];
  const overall = Math.round(pct(done, total) * 100);


  const pill = "inline-flex items-center gap-1.5 rounded-full bg-surface py-1 pl-2 pr-3 text-sm text-ink-2 shadow-inset-line";

  return (
    <AppShell>
      <div className="mx-auto grid max-w-xl gap-9">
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
          {me.bio && <p className="mx-auto mt-2 max-w-[34ch] text-pretty text-[15px] leading-relaxed text-ink-2">{me.bio}</p>}
          {t ? (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <span className={pill}><Flame size={18} strokeWidth={2} className="text-coral-500" aria-hidden /><b className="tabular font-semibold text-ink">{t.streak}</b> day streak</span>
              <span className={pill}><Snowflake size={18} strokeWidth={2} className="text-[#4f86b5]" aria-hidden /><b className="tabular font-semibold text-ink">{t.freezesRemaining}</b> {t.freezesRemaining === 1 ? "freeze" : "freezes"}</span>
            </div>
          ) : <div className="mt-3 flex justify-center gap-2"><Sk className="h-8 w-32 rounded-full" /><Sk className="h-8 w-24 rounded-full" /></div>}
          <Button variant="outline" size="sm" icon={Pencil} onClick={() => setEditing(true)} className="mt-4">Edit profile</Button>
          <p role="status" aria-live="polite" className={cn("mt-3 flex items-center justify-center gap-1.5 text-sm font-medium text-sage-700", !updated && "sr-only")}>{updated && <><Check size={16} aria-hidden /> Profile updated.</>}</p>
        </header>

        <BalanceList />

        {/* Course progress as a timeline: the unit you are in, the next one, and the rest on request */}
        <section>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Course</h2>
            <p className="tabular text-sm text-muted">{t ? `${done} of ${total} lessons · ${unitsDone} ${unitsDone === 1 ? "unit" : "units"} done` : " "}</p>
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
