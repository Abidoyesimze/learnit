"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check } from "@/components/icons";
import type { PartnerStats } from "@learnit/backend/partner";
import { Notice, PageHeader } from "@/components/ui";
import { Sk } from "@/components/ui/Sk";

const PAGE = 50;
const n = (v: number) => v.toLocaleString("en");

/** "today", "yesterday", "3 days ago", or "never" for someone who has not taken a lesson. */
function ago(iso: string | null) {
  if (!iso) return "never";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

/** Percent change against the week before, or null when there is nothing to compare with. */
const change = (now: number, prev: number) => (prev > 0 ? Math.round(((now - prev) / prev) * 100) : null);

function Tick({ on, label }: { on: boolean; label: string }) {
  return on
    ? <span className="inline-grid h-5 w-5 place-items-center rounded-full bg-sage-100 text-sage-700" role="img" aria-label={`${label}: done`}><Check size={12} aria-hidden /></span>
    : <span className="inline-grid h-5 w-5 place-items-center rounded-full border border-dashed border-line text-[11px] text-muted" role="img" aria-label={`${label}: not yet`}>–</span>;
}

function Stat({ label, value, unit, delta }: { label: string; value: string; unit?: string; delta?: number | null }) {
  return (
    <div className="min-w-0">
      <p className="tabular text-2xl font-semibold tracking-[-0.02em] text-ink">
        {value}{unit && <span className="ml-0.5 text-[13px] font-medium text-muted">{unit}</span>}
        {delta !== null && delta !== undefined && delta !== 0 && <span className={`ml-1.5 text-xs font-medium ${delta > 0 ? "text-sage-700" : "text-amber-700"}`}>{delta > 0 ? "▲" : "▼"}{Math.abs(delta)}%</span>}
      </p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

/** Public progress page for the Blocstreet partnership. No sign-in, usernames and step ticks only. */
export default function BlocstreetPage() {
  const [filter, setFilter] = useState<"all" | "todo">("all");
  const [shown, setShown] = useState(PAGE);
  const { data, isError, isLoading } = useQuery({
    queryKey: ["partner-blocstreet"],
    queryFn: async () => {
      const res = await fetch("/api/partners/blocstreet");
      if (!res.ok) throw new Error("partner");
      return (await res.json()) as PartnerStats;
    },
  });

  if (isError) return <main className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12"><Notice tone="danger" title="We could not load this page">Check your connection, then refresh.</Notice></main>;
  if (isLoading || !data) return <main className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12"><div role="status" aria-busy="true" aria-label="Loading" className="space-y-6"><Sk className="h-8 w-48" /><Sk className="h-20 w-full" /><Sk className="h-40 w-full" /></div></main>;

  const d = data, e = d.engagement;
  const steps: [string, number][] = [["Signed up", d.funnel.signedUp], ["Verified", d.funnel.verified], ["Claimed G$", d.funnel.claimed], ["Passed a lesson", d.funnel.lesson], ["Voted", d.funnel.voted]];
  const people = d.people.filter((p) => filter === "all" || !(p.verified && p.claimed && p.lesson && p.voted));
  const chip = (on: boolean) => `rounded-full border px-3 py-1 text-[13px] transition-colors duration-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 ${on ? "border-ink bg-ink text-canvas" : "border-line text-ink hover:bg-sunken"}`;

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12">
      <PageHeader eyebrow="LearnIt × Blocstreet" title="Blocstreet progress" />

      <section className="mt-8" aria-label="Headline">
        <p className="flex flex-wrap items-baseline gap-x-2.5"><span className="tabular text-6xl font-semibold leading-none tracking-[-0.03em] text-ink">{n(d.fullyDone)}</span><span className="text-lg text-muted">fully done</span></p>
        <p className="tabular mt-3 text-[13px] text-muted">{n(d.brought)} signed up with an agent code · day {d.day}</p>
        {d.brought === 0 && <p className="mt-3 rounded-input border border-dashed border-line p-3 text-[13px] text-muted">Nothing yet. This fills in as people sign up with an agent&apos;s code.</p>}
        <p className="mt-3 text-[13px] text-muted">Fully done means verified with GoodDollar, claimed G$ UBI, passed a lesson and voted for LearnIt. Goal: {n(d.goal)}.</p>
      </section>

      <section className="mt-8" aria-label="How far people get">
        <h2 className="text-[15px] font-semibold text-ink">How far people get</h2>
        <ul className="mt-3 space-y-3.5">
          {steps.map(([label, count]) => (
            <li key={label}>
              <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-ink">{label}</span><span className="tabular font-semibold text-ink">{n(count)}</span></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-sunken" aria-hidden><div className="h-full rounded-full bg-sage-600" style={{ width: `${d.brought ? Math.round((count / d.brought) * 100) : 0}%` }} /></div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8" aria-label="Engagement">
        <h2 className="text-[15px] font-semibold text-ink">Engagement</h2>
        <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Active this week" value={n(e.activeWeek)} delta={change(e.activeWeek, e.activePrevWeek)} />
          <Stat label="Lessons passed" value={n(e.lessonsPassed)} />
          <Stat label="Came back after a week" value={e.cameBackPct === null ? "–" : String(e.cameBackPct)} unit={e.cameBackPct === null ? undefined : "%"} />
          <Stat label="Learning time this week" value={n(Math.round(e.hoursWeek))} unit="h" delta={change(e.hoursWeek, e.hoursPrevWeek)} />
        </div>
      </section>

      <section className="mt-8" aria-label="Agents">
        <h2 className="text-[15px] font-semibold text-ink">By agent</h2>
        {d.agents.length === 0 ? <p className="mt-3 text-[13px] text-muted">No agents yet.</p> : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-xs text-muted"><th className="border-b border-line py-1.5 pr-3 font-medium">Agent</th><th className="border-b border-line py-1.5 pl-3 text-right font-medium">Brought</th><th className="border-b border-line py-1.5 pl-3 text-right font-medium">Fully done</th></tr></thead>
              <tbody>{d.agents.map((a) => (
                <tr key={a.username}><td className="border-b border-line py-2.5 pr-3 text-ink">{a.username}</td><td className="tabular border-b border-line py-2.5 pl-3 text-right">{n(a.brought)}</td><td className="tabular border-b border-line py-2.5 pl-3 text-right">{n(a.fullyDone)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-8" aria-label="People">
        <h2 className="text-[15px] font-semibold text-ink">People</h2>
        <div className="mt-3 flex gap-2" role="group" aria-label="Filter people">
          <button type="button" className={chip(filter === "all")} aria-pressed={filter === "all"} onClick={() => { setFilter("all"); setShown(PAGE); }}>Everyone</button>
          <button type="button" className={chip(filter === "todo")} aria-pressed={filter === "todo"} onClick={() => { setFilter("todo"); setShown(PAGE); }}>Not done yet</button>
        </div>
        {d.people.length === 0 ? <p className="mt-3 rounded-input border border-dashed border-line p-3 text-[13px] text-muted">No one yet. People show up here, by username, once they sign up.</p> : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-xs text-muted">
                <th className="border-b border-line py-1.5 pr-3 font-medium">Username</th>
                {["Verified", "Claimed", "Lesson", "Voted"].map((h) => <th key={h} className="border-b border-line py-1.5 pr-3 font-medium">{h}</th>)}
                <th className="border-b border-line py-1.5 text-right font-medium">Last active</th>
              </tr></thead>
              <tbody>{people.slice(0, shown).map((p) => (
                <tr key={p.username}>
                  <td className="whitespace-nowrap border-b border-line py-2.5 pr-3 text-ink">{p.username}</td>
                  <td className="border-b border-line py-2.5 pr-3"><Tick on={p.verified} label="Verified" /></td>
                  <td className="border-b border-line py-2.5 pr-3"><Tick on={p.claimed} label="Claimed" /></td>
                  <td className="border-b border-line py-2.5 pr-3"><Tick on={p.lesson} label="Passed a lesson" /></td>
                  <td className="border-b border-line py-2.5 pr-3"><Tick on={p.voted} label="Voted" /></td>
                  <td className="whitespace-nowrap border-b border-line py-2.5 text-right text-muted">{ago(p.lastActive)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {people.length > shown && <button type="button" onClick={() => setShown((s) => s + PAGE)} className={`${chip(false)} mt-3`}>Show more</button>}
      </section>

      <p className="mt-10 text-xs text-muted">Updated every few minutes.</p>
    </main>
  );
}
