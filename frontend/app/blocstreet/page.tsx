"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { PartnerPerson, PartnerStats } from "@learnit/backend/partner";
import { Logo } from "@/components/Logo";
import { Badge, Card, CardHeader, Notice, PageHeader, Progress } from "@/components/ui";
import { Sk } from "@/components/ui/Sk";
import { cn } from "@/lib/cn";

const PAGE = 50;
const DAY_MS = 86_400_000;
const n = (v: number) => v.toLocaleString("en");
const STEPS = ["Verify", "Claim G$", "Pass a lesson", "Vote"] as const;

/** Seat colours, from fully onboarded down to signed up only. Index matches PartnerStats.stages read backwards. */
const STAGES = [
  { label: "Fully onboarded", cls: "bg-ink" },
  { label: "3 of 4 steps", cls: "bg-sage-600" },
  { label: "2 of 4 steps", cls: "bg-sage-500" },
  { label: "1 of 4 steps", cls: "bg-sage-300" },
  { label: "Signed up only", cls: "bg-sage-100" },
] as const;

/** "Today", "Yesterday", "3 days ago", or "Never" for someone who has not taken a lesson. */
function ago(iso: string | null) {
  if (!iso) return "Never";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / DAY_MS);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
}

/** Percent change against the week before, or null when there is nothing to compare with. */
const change = (now: number, prev: number) => (prev > 0 ? Math.round(((now - prev) / prev) * 100) : null);

function Change({ pct }: { pct: number | null }) {
  if (pct === null || pct === 0) return null;
  return <Badge tone={pct > 0 ? "sage" : "coral"}>{pct > 0 ? "Up" : "Down"} {Math.abs(pct)}% on last week</Badge>;
}

const stepsDone = (p: PartnerPerson) => [p.verified, p.claimed, p.lesson, p.voted].filter(Boolean).length;
/** Not fully onboarded and no lesson for a week or more. Someone who joined in the last week is not counted as quiet yet. */
const isQuiet = (p: PartnerPerson) => {
  if (stepsDone(p) === 4) return false;
  const since = p.lastActive ?? p.joined;
  return Date.now() - new Date(since).getTime() >= 7 * DAY_MS;
};

const FILTERS = {
  all: { label: "Everyone", keep: () => true },
  todo: { label: "Not done yet", keep: (p: PartnerPerson) => stepsDone(p) < 4 },
  quiet: { label: "Inactive a week or more", keep: isQuiet },
  done: { label: "Fully onboarded", keep: (p: PartnerPerson) => stepsDone(p) === 4 },
} as const;
type Filter = keyof typeof FILTERS;

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-app px-4 pb-16 pt-5 sm:px-6">
      <div className="flex items-center gap-2.5">
        <Logo />
        <span className="text-[15px] font-medium text-muted">× Blocstreet</span>
      </div>
      {children}
    </main>
  );
}

/** Public progress page for the Blocstreet partnership. No sign-in, usernames and step marks only. */
export default function BlocstreetPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);
  const { data, isError, isLoading } = useQuery({
    queryKey: ["partner-blocstreet"],
    queryFn: async () => {
      const res = await fetch("/api/partners/blocstreet");
      if (!res.ok) throw new Error("partner");
      return (await res.json()) as PartnerStats;
    },
  });

  if (isError) return <Shell><Notice tone="danger" title="We could not load this page" className="mt-10">Check your connection, then refresh.</Notice></Shell>;
  if (isLoading || !data) {
    return (
      <Shell>
        <div role="status" aria-busy="true" aria-label="Loading" className="mt-10 grid gap-4">
          <Sk className="h-10 w-72 rounded-lg" />
          <div className="grid gap-4 md:grid-cols-[1.3fr_1fr_1fr]">{[0, 1, 2].map((i) => <Sk key={i} className="h-36 rounded-card" />)}</div>
          <Sk className="h-64 rounded-card" />
        </div>
      </Shell>
    );
  }

  const d = data, e = d.engagement;
  const goalPct = Math.min(100, Math.round((d.fullyDone / d.goal) * 100));
  const open = Math.max(0, d.goal - d.brought);
  // Seats run from fully onboarded down to signed up only, then the open ones.
  const seatCounts = [...d.stages].reverse();
  const steps: [string, number][] = [["Verified with GoodDollar", d.funnel.verified], ["Claimed G$ UBI", d.funnel.claimed], ["Passed a lesson", d.funnel.lesson], ["Voted for LearnIt", d.funnel.voted]];
  const gaps = steps.map(([label, count]) => [label, d.brought - count] as const);
  const biggest = gaps.reduce((m, g) => (g[1] > m[1] ? g : m), gaps[0]);
  const maxBrought = Math.max(1, ...d.agents.map((a) => a.brought));
  const people = d.people.filter(FILTERS[filter].keep);
  const chip = (on: boolean) => cn("min-h-9 rounded-full border px-3.5 text-[13px] font-medium transition-colors duration-100", on ? "border-ink bg-ink text-canvas" : "border-line bg-surface text-ink hover:bg-sunken");

  return (
    <Shell>
      <PageHeader className="mt-9" eyebrow="Partnership progress" title={`${n(d.fullyDone)} ${d.fullyDone === 1 ? "person" : "people"} fully onboarded`}
        description={`Day ${d.day} of the LearnIt and Blocstreet partnership. Fully onboarded means verified with GoodDollar, claimed G$ UBI, passed a lesson and voted for LearnIt.`} />

      {d.brought === 0 && <Notice tone="info" className="mt-6">Nothing yet. This fills in as people sign up with an agent&apos;s invite link.</Notice>}

      <section className="mt-7 grid gap-4 md:grid-cols-[1.3fr_1fr_1fr]" aria-label="Key figures">
        <Card className="grain relative overflow-hidden border-ink bg-ink p-6 text-white">
          <p className="text-sm font-medium text-white/70">Toward the goal</p>
          <p className="mt-3 whitespace-nowrap font-mono tabular text-[2.25rem] font-semibold leading-none tracking-[-0.03em]">{n(d.fullyDone)} <span className="font-sans text-base font-medium text-white/60">of {n(d.goal)}</span></p>
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/[0.18]" role="progressbar" aria-label="Share of the goal reached" aria-valuemin={0} aria-valuemax={100} aria-valuenow={goalPct}>
            <div className="h-full rounded-full bg-sage-300" style={{ width: `${goalPct}%` }} />
          </div>
          <p className="mt-3 text-[13px] text-white/60">{goalPct}% of the goal. {n(Math.max(0, d.goal - d.fullyDone))} to go.</p>
        </Card>
        <Card className="p-6">
          <p className="text-sm font-medium text-muted">Signed up with an agent</p>
          <p className="mt-3 font-mono tabular text-[2.25rem] font-semibold leading-none tracking-[-0.03em] text-ink">{n(d.brought)}</p>
          {d.broughtWeek > 0 && <p className="mt-3"><Badge tone="sage">+{n(d.broughtWeek)} this week</Badge></p>}
        </Card>
        <Card className="p-6">
          <p className="text-sm font-medium text-muted">Active this week</p>
          <p className="mt-3 font-mono tabular text-[2.25rem] font-semibold leading-none tracking-[-0.03em] text-ink">{n(e.activeWeek)}</p>
          <p className="mt-3 empty:hidden"><Change pct={change(e.activeWeek, e.activePrevWeek)} /></p>
        </Card>
      </section>

      <Card className="mt-4 p-6">
        <CardHeader title={`${n(d.goal)} seats, one per person`} description="Each square is a person the partnership aims to bring in, shaded by how far they got."
          action={<Badge tone="neutral" className="tabular">{n(open)} open</Badge>} />
        <ul className="mt-4 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[13px] text-ink-2">
          {STAGES.map((s, i) => <li key={s.label} className="flex items-center gap-1.5"><span className={cn("h-2.5 w-2.5 rounded-[3px]", s.cls)} aria-hidden />{s.label} <b className="tabular font-semibold">{n(seatCounts[i])}</b></li>)}
          <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-sunken shadow-inset-line" aria-hidden />Open <b className="tabular font-semibold">{n(open)}</b></li>
        </ul>
        <div role="img" aria-label={`${n(d.fullyDone)} of ${n(d.goal)} fully onboarded, ${n(d.brought)} signed up`}
          className="mt-4 grid grid-cols-[repeat(25,minmax(0,1fr))] gap-0.5 sm:grid-cols-[repeat(40,minmax(0,1fr))] sm:gap-[3px]">
          {STAGES.flatMap((s, i) => Array.from({ length: seatCounts[i] }, (_, k) => <span key={`${i}-${k}`} className={cn("aspect-square rounded-[3px]", s.cls)} />))}
          {Array.from({ length: open }, (_, k) => <span key={`o-${k}`} className="aspect-square rounded-[3px] bg-sunken" />)}
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-6">
          <CardHeader title="Where people stop" description={d.brought && biggest[1] > 0 ? `Most often missing: "${biggest[0].toLowerCase()}". ${n(biggest[1])} of ${n(d.brought)} have not done it yet.` : "How many of the people who signed up have done each step."} />
          <ul className="mt-1">
            <li className="mt-4">
              <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-ink">Signed up</span><span className="tabular font-semibold text-ink">{n(d.brought)}</span></div>
              <Progress className="mt-1.5" value={d.brought ? 1 : 0} label="Signed up" />
            </li>
            {steps.map(([label, count], i) => (
              <li key={label} className="mt-4">
                <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-ink">{label}</span><span className="tabular font-semibold text-ink">{n(count)} <span className="font-normal text-muted">{d.brought ? Math.round((count / d.brought) * 100) : 0}%</span></span></div>
                <Progress className="mt-1.5" value={d.brought ? count / d.brought : 0} tone={i === steps.length - 1 ? "navy" : "sage"} label={label} />
                {d.brought - count > 0 && <p className="tabular mt-1 text-[13px] text-coral-700">{n(d.brought - count)} not yet</p>}
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-6">
          <CardHeader title="By agent" description="People each agent brought in. The navy part is fully onboarded." />
          {d.agents.length === 0 ? <p className="mt-4 text-[13px] text-muted">No agents yet.</p> : (
            <ul className="mt-1">
              {d.agents.map((a) => (
                <li key={a.username} className="mt-3.5 grid grid-cols-[6rem_minmax(0,1fr)_4rem] items-center gap-3 text-sm sm:grid-cols-[7rem_minmax(0,1fr)_4.5rem]">
                  <span className="truncate text-ink">{a.username}</span>
                  <span className="relative h-2.5 overflow-hidden rounded-full bg-sunken" role="img" aria-label={`${a.username}: ${a.brought} brought in, ${a.fullyDone} fully onboarded`}>
                    <span className="absolute inset-y-0 left-0 rounded-full bg-sage-300" style={{ width: `${(a.brought / maxBrought) * 100}%` }} />
                    <span className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: `${(a.fullyDone / maxBrought) * 100}%` }} />
                  </span>
                  <span className="tabular whitespace-nowrap text-right text-ink-2">{n(a.fullyDone)} / {n(a.brought)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4 p-6">
        <CardHeader title="Are people sticking around?" description="This week, compared with last week." />
        <dl className="mt-4 grid grid-cols-2 gap-5 sm:grid-cols-4">
          {([
            ["Active this week", n(e.activeWeek), undefined, change(e.activeWeek, e.activePrevWeek)],
            ["Lessons passed", n(e.lessonsPassed), undefined, null],
            ["Came back after a week", e.cameBackPct === null ? "–" : String(e.cameBackPct), e.cameBackPct === null ? undefined : "%", null],
            ["Learning time this week", n(Math.round(e.hoursWeek)), "h", change(e.hoursWeek, e.hoursPrevWeek)],
          ] as const).map(([label, value, unit, pct]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[13px] font-medium text-muted">{label}</dt>
              <dd className="tabular mt-1 text-2xl font-semibold tracking-[-0.02em] text-ink">{value}{unit && <span className="ml-0.5 text-sm font-medium text-muted">{unit}</span>}</dd>
              {pct !== null && pct !== 0 && <dd className="mt-1"><Change pct={pct} /></dd>}
            </div>
          ))}
        </dl>
      </Card>

      <Card className="mt-4 p-6">
        <CardHeader title="People" description="Newest first. The four marks are: verified, claimed, lesson, voted." />
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter people">
          {(Object.keys(FILTERS) as Filter[]).map((k) => (
            <button key={k} type="button" className={chip(filter === k)} aria-pressed={filter === k} onClick={() => { setFilter(k); setShown(PAGE); }}>{FILTERS[k].label}</button>
          ))}
        </div>
        {d.people.length === 0 ? <p className="mt-4 rounded-input border border-dashed border-line p-3 text-[13px] text-muted">No one yet. People show up here, by username, once they sign up.</p>
          : people.length === 0 ? <p className="mt-4 text-[13px] text-muted">No one matches this filter.</p> : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-xs text-muted">
                <th className="border-b border-line py-1.5 pr-3 font-medium">Username</th>
                <th className="hidden border-b border-line py-1.5 pr-3 font-medium sm:table-cell">Agent</th>
                <th className="border-b border-line py-1.5 pr-3 font-medium">Progress</th>
                <th className="border-b border-line py-1.5 text-right font-medium">Last active</th>
              </tr></thead>
              <tbody>{people.slice(0, shown).map((p) => {
                const s = stepsDone(p), full = s === 4;
                const next = STEPS[[p.verified, p.claimed, p.lesson, p.voted].findIndex((x) => !x)];
                return (
                  <tr key={p.username}>
                    <td className="whitespace-nowrap border-b border-line py-2.5 pr-3 text-ink">{p.username}</td>
                    <td className="hidden whitespace-nowrap border-b border-line py-2.5 pr-3 text-muted sm:table-cell">{p.agent}</td>
                    <td className="border-b border-line py-2.5 pr-3">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex gap-[3px]" role="img" aria-label={`${s} of 4 steps done`}>
                          {[p.verified, p.claimed, p.lesson, p.voted].map((on, i) => <span key={i} className={cn("h-1.5 w-3 rounded-full sm:w-[18px]", full ? "bg-ink" : on ? "bg-sage-500" : "bg-sunken")} />)}
                        </span>
                        {full ? <Badge tone="navy">Fully onboarded</Badge> : <Badge tone={isQuiet(p) ? "coral" : "neutral"}>Next: {next}</Badge>}
                      </span>
                    </td>
                    <td className="whitespace-nowrap border-b border-line py-2.5 text-right text-muted">{ago(p.lastActive)}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
        {people.length > shown && <button type="button" onClick={() => setShown((v) => v + PAGE)} className={cn(chip(false), "mt-3")}>Show more</button>}
      </Card>

      <p className="mt-6 text-xs text-muted">Updated every few minutes. Usernames and steps only, never wallets or emails.</p>
    </Shell>
  );
}
