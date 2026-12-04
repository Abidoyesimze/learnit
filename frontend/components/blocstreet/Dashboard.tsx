"use client";
import { useMemo, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import * as Tabs from "@radix-ui/react-tabs";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import type { ColumnDef } from "@tanstack/react-table";
import { Check, Copy } from "@/components/icons";
import type { PartnerPerson, PartnerStats } from "@learnit/backend/partner";
import { draftPost } from "@learnit/backend/partnerPost";
import type { BoardAgent, DayPoint } from "@learnit/backend/partnerRoles";
import { Button, Notice, fieldClass } from "@/components/ui";
import { ActivityChart, AgentChart, FunnelChart } from "@/components/blocstreet/charts";
import { DataTable } from "@/components/blocstreet/DataTable";
import { UserPill, type PillUser } from "@/components/blocstreet/UserPill";
import { AddAgentDialog, ChangeCodeDialog, ConfirmDialog, Hint, RowMenu } from "@/components/blocstreet/overlays";
import { ApiError, useApi } from "@/lib/useApi";
import { appInviteLink } from "@/lib/referral";

export const API = "/api/partners/blocstreet";
const MARKET = process.env.NEXT_PUBLIC_BLOCSTREET_MARKET || "";
const n = (v: number) => v.toLocaleString("en");

export type Note = { id: string; agent: string; text: string | null; day: string; createdAt: string };
export type LogRow = { id: string; kind: string; count: number; text: string | null; day: string; createdAt: string };
export type LeadData = { role: "lead"; stats: PartnerStats; series: DayPoint[]; board: BoardAgent[]; talks: number; notes: Note[] };
export type AgentData = { role: "agent"; me: { id: string; name: string; code: string; talks: number }; stats: PartnerStats; series: DayPoint[]; logs: LogRow[] };
export type Data = LeadData | AgentData;

function ago(iso: string | null) {
  if (!iso) return "never";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}
const change = (now: number, prev: number) => (prev > 0 ? Math.round(((now - prev) / prev) * 100) : null);
const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-[13px] transition-colors sm:py-1 duration-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 ${on ? "border-ink bg-ink text-canvas" : "border-line text-ink hover:bg-sunken"}`;
const today = () => new Date().toISOString().slice(0, 10);
const card = "rounded-card border border-line bg-surface p-3.5 shadow-card sm:p-4";
/** 16px on a phone so iOS does not zoom the page when a field is tapped. */
const field = `${fieldClass} max-sm:!text-base`;

function Tick({ on, label }: { on: boolean; label: string }) {
  return on
    ? <span className="inline-grid h-5 w-5 place-items-center rounded-full bg-sage-100 text-sage-700" role="img" aria-label={`${label}: done`}><Check size={12} aria-hidden /></span>
    : <span className="inline-grid h-5 w-5 place-items-center rounded-full border border-dashed border-line text-[11px] text-muted" role="img" aria-label={`${label}: not yet`}>–</span>;
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={`${chip(false)} inline-flex items-center gap-1.5`} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* the text is on screen */ }
    }}>
      {done ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}{done ? "Copied" : label}
    </button>
  );
}

/** The funnel steps, defined once. The stat tiles and the funnel chart both read this list, so a number can never differ between them. */
const stepsOf = (d: PartnerStats): [string, number][] => [["Signed up", d.funnel.signedUp], ["Verified", d.funnel.verified], ["Claimed G$", d.funnel.claimed], ["Passed a lesson", d.funnel.lesson], ["Voted", d.funnel.voted]];

function Tile({ label, value, sub, delta }: { label: ReactNode; value: string; sub?: string; delta?: number | null }) {
  return (
    <li className={`${card} min-w-0`}>
      <p className="truncate text-xs text-muted">{label}</p>
      <p className="tabular mt-1 text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl">
        {value}
        {delta !== null && delta !== undefined && delta !== 0 && <span className={`ml-1.5 text-xs font-medium ${delta > 0 ? "text-sage-700" : "text-amber-700"}`}>{delta > 0 ? "▲" : "▼"}{Math.abs(delta)}%</span>}
      </p>
      {sub && <p className="tabular mt-0.5 text-xs text-muted">{sub}</p>}
    </li>
  );
}

function Tiles({ d }: { d: PartnerStats }) {
  const steps = stepsOf(d);
  const e = d.engagement;
  return (
    <section aria-label="Key numbers">
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
        {steps.map(([label, count], k) => <Tile key={label} label={label} value={n(count)} sub={k === 0 ? (d.brought ? `+${n(d.broughtWeek)} this week` : undefined) : d.brought ? `${Math.round((count / d.brought) * 100)}% of signups` : "–"} />)}
        <Tile label={<Hint text="Verified with GoodDollar, claimed G$ UBI, passed a lesson and voted for LearnIt. All four.">Fully done</Hint>} value={n(d.fullyDone)} sub={`${n(e.activeWeek)} active this week`} delta={change(e.activeWeek, e.activePrevWeek)} />
      </ul>
      {d.brought === 0 && <p className="mt-3 rounded-input border border-dashed border-line p-3 text-[13px] text-muted">Nothing yet. This fills in as people sign up with an agent&apos;s link.</p>}
    </section>
  );
}

function Engagement({ d }: { d: PartnerStats }) {
  const e = d.engagement;
  const rows: { label: ReactNode; value: string; delta?: number | null }[] = [
    { label: "Active this week", value: n(e.activeWeek), delta: change(e.activeWeek, e.activePrevWeek) },
    { label: "Lessons passed", value: n(e.lessonsPassed) },
    { label: <Hint text="Share of people, a week or more after signing up, who took a lesson more than a week after they joined.">Came back after a week</Hint>, value: e.cameBackPct === null ? "–" : `${e.cameBackPct}%` },
    { label: "Learning time this week", value: `${n(Math.round(e.hoursWeek))} h`, delta: change(e.hoursWeek, e.hoursPrevWeek) },
  ];
  return (
    <section className={card} aria-label="Are people sticking around">
      <h3 className="text-[15px] font-semibold text-ink">Are people sticking around?</h3>
      <p className="mt-0.5 text-[13px] text-muted">This week, compared with last week.</p>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {rows.map(({ label, value, delta }, k) => (
          <div key={k}><dd className="tabular text-xl font-semibold text-ink">{value}{delta ? <span className={`ml-1.5 text-xs font-medium ${delta > 0 ? "text-sage-700" : "text-amber-700"}`}>{delta > 0 ? "▲" : "▼"}{Math.abs(delta)}%</span> : null}</dd><dt className="text-xs text-muted">{label}</dt></div>
        ))}
      </dl>
    </section>
  );
}

function Overview({ stats, series, board, showTalks }: { stats: PartnerStats; series: DayPoint[]; board?: BoardAgent[]; showTalks: boolean }) {
  return (
    <div className="space-y-4">
      <Tiles d={stats} />
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3"><ActivityChart series={series} showTalks={showTalks} /></div>
        <div className="lg:col-span-2"><FunnelChart steps={stepsOf(stats)} total={stats.brought} /></div>
      </div>
      <div className={board ? "grid gap-4 lg:grid-cols-5" : ""}>
        {board && <div className="lg:col-span-3"><AgentChart board={board} /></div>}
        <div className={board ? "lg:col-span-2" : ""}><Engagement d={stats} /></div>
      </div>
    </div>
  );
}

/* ---------- People ---------- */

type Filter = "all" | "todo" | "idle" | "done";
const FILTERS: [Filter, string][] = [["all", "Everyone"], ["todo", "Not done yet"], ["idle", "Inactive a week or more"], ["done", "Fully onboarded"]];
const done = (p: PartnerPerson) => p.verified && p.claimed && p.lesson && p.voted;
const idle = (p: PartnerPerson) => !p.lastActive || Date.now() - new Date(p.lastActive).getTime() >= 7 * 86_400_000;
const flag = (key: "verified" | "claimed" | "lesson" | "voted", label: string): ColumnDef<PartnerPerson> => ({
  id: key, header: label, accessorFn: (p) => (p[key] ? 1 : 0), cell: ({ row }) => <Tick on={row.original[key]} label={label} />,
});
/** Which columns to show: the agent only matters to the lead. On a phone the agent and last activity fold under the username so nothing needs a sideways scroll. */
const peopleColumns = (showAgent: boolean): ColumnDef<PartnerPerson>[] => [
  {
    accessorKey: "username", header: "Username",
    cell: ({ row: { original: p } }) => (
      <div className="min-w-0"><span className="block whitespace-nowrap text-ink">{p.username}</span>
        <span className="block text-xs text-muted sm:hidden">{showAgent ? `via ${p.agent} · ` : ""}{p.lastActive ? `active ${ago(p.lastActive)}` : "no lesson yet"}</span></div>
    ),
  },
  ...(showAgent ? [{ accessorKey: "agent", header: "Agent", meta: { hideBelow: "sm" }, cell: ({ getValue }) => <span className="whitespace-nowrap text-ink-2">{String(getValue())}</span> } as ColumnDef<PartnerPerson>] : []),
  { id: "joined", header: "Joined", meta: { hideBelow: "md" }, accessorFn: (p) => Date.parse(p.joined), cell: ({ row }) => <span className="whitespace-nowrap text-muted">{ago(row.original.joined)}</span> },
  flag("verified", "Verified"), flag("claimed", "Claimed"), flag("lesson", "Lesson"), flag("voted", "Voted"),
  { id: "lastActive", header: "Last active", meta: { right: true, hideBelow: "sm" }, accessorFn: (p) => (p.lastActive ? Date.parse(p.lastActive) : 0), cell: ({ row }) => <span className="whitespace-nowrap text-muted">{ago(row.original.lastActive)}</span> },
];

function People({ d, showAgent = false }: { d: PartnerStats; showAgent?: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const columns = useMemo(() => peopleColumns(showAgent), [showAgent]);
  const rows = useMemo(() => d.people.filter((p) => (filter === "todo" ? !done(p) : filter === "done" ? done(p) : filter === "idle" ? idle(p) : true) && (!q.trim() || p.username.toLowerCase().includes(q.trim().toLowerCase()))), [d.people, filter, q]);
  return (
    <section className={card} aria-label="People">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="text-[15px] font-semibold text-ink">People</h3><p className="mt-0.5 text-[13px] text-muted">The four marks are: verified, claimed, lesson, voted.</p></div>
        <div className="w-full sm:w-auto"><label htmlFor="people-q" className="sr-only">Search by username</label><input id="people-q" type="search" placeholder="Search username" className={`${field} !h-10 !w-full !py-1.5 sm:!h-9 sm:!w-48 sm:!text-[13px]`} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <ToggleGroup.Root type="single" value={filter} onValueChange={(v) => v && setFilter(v as Filter)} aria-label="Filter people" className="mt-3 flex flex-wrap gap-2">
        {FILTERS.map(([k, l]) => <ToggleGroup.Item key={k} value={k} className={`${chip(false)} data-[state=on]:border-ink data-[state=on]:bg-ink data-[state=on]:text-canvas`}>{l}</ToggleGroup.Item>)}
      </ToggleGroup.Root>
      <div className="mt-3">
        <DataTable data={rows} columns={columns} initialSort={[{ id: "lastActive", desc: true }]} label="People" resetKey={`${filter}|${q}`}
          empty={d.people.length === 0 ? "No one yet. People show up here, by username, once they sign up." : "No one matches that."} />
      </div>
    </section>
  );
}

/* ---------- Lead ---------- */

const STATUS: Record<BoardAgent["status"], string> = { active: "Active", invited: "Not signed in yet", removed: "Removed" };

function AgentsTab({ rows, refresh }: { rows: BoardAgent[]; refresh: () => void }) {
  const api = useApi();
  const [showRemoved, setShowRemoved] = useState(false);
  const [target, setTarget] = useState<BoardAgent | null>(null);
  const [recode, setRecode] = useState<BoardAgent | null>(null);
  const [added, setAdded] = useState<{ name: string; code: string; restored: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toggle = useMutation({
    mutationFn: (a: BoardAgent) => api(`${API}/agents/${a.id}`, a.active ? { method: "DELETE" } : { method: "PATCH", body: JSON.stringify({ active: true }) }),
    onSuccess: () => { setError(null); setTarget(null); refresh(); },
    onError: (e) => { setTarget(null); setError(e instanceof Error ? e.message : "Could not change that agent."); },
  });
  const data = useMemo(() => rows.filter((r) => showRemoved || r.active), [rows, showRemoved]);
  const removed = rows.filter((r) => !r.active).length;
  const columns = useMemo<ColumnDef<BoardAgent>[]>(() => [
    { accessorKey: "name", header: "Agent", cell: ({ row: { original: a } }) => <div className={`min-w-0 ${a.active ? "" : "text-muted"}`}><span className="block text-ink">{a.name}</span><span className="block break-all text-xs text-muted">{a.email} · {STATUS[a.status]}</span><span className="mt-0.5 block text-xs text-muted md:hidden">Code <code className="rounded bg-sunken px-1 text-ink">{a.code}</code></span></div> },
    { accessorKey: "code", header: "Code", meta: { hideBelow: "md" }, cell: ({ getValue }) => <code className="rounded bg-sunken px-1.5 py-0.5 text-xs text-ink">{String(getValue())}</code> },
    { accessorKey: "talks", header: "Talks", meta: { right: true }, cell: ({ getValue }) => <span className="tabular">{n(Number(getValue()))}</span> },
    { accessorKey: "brought", header: "Signups", meta: { right: true }, cell: ({ getValue }) => <span className="tabular">{n(Number(getValue()))}</span> },
    { accessorKey: "fullyDone", header: "Fully done", meta: { right: true, hideBelow: "md" }, cell: ({ getValue }) => <span className="tabular">{n(Number(getValue()))}</span> },
    { id: "lastLogAt", header: "Last log", meta: { right: true, hideBelow: "md" }, accessorFn: (a) => (a.lastLogAt ? Date.parse(a.lastLogAt) : 0), cell: ({ row }) => <span className="whitespace-nowrap text-muted">{row.original.lastLogAt ? ago(row.original.lastLogAt) : "–"}</span> },
    {
      id: "actions", header: () => <span className="sr-only">Actions</span>, enableSorting: false, meta: { right: true },
      cell: ({ row: { original: a } }) => (
        <RowMenu label={`Actions for ${a.name}`} actions={[
          { label: "Copy link", disabled: !a.active, onSelect: () => navigator.clipboard?.writeText(appInviteLink(a.code)) },
          { label: "Copy code", disabled: !a.active, onSelect: () => navigator.clipboard?.writeText(a.code) },
          { label: "Change code", disabled: !a.active, onSelect: () => setRecode(a) },
          a.active ? { label: "Remove agent", onSelect: () => setTarget(a) } : { label: "Bring back", onSelect: () => toggle.mutate(a) },
        ]} />
      ),
    },
  ], [toggle]);
  return (
    <section className={card} aria-label="Agents">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="text-[15px] font-semibold text-ink">Agent board</h3><p className="mt-0.5 text-[13px] text-muted">Talks are what each agent logs. Signups are people who joined with their link.</p></div>
        <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto sm:justify-end">
          {removed > 0 && <label className="flex items-center gap-2 text-[13px] text-muted"><input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} className="h-4 w-4 accent-[var(--ink)]" />Show removed ({removed})</label>}
          <AddAgentDialog onAdded={(r, name) => { setAdded({ name, code: r.code, restored: r.restored }); refresh(); }} trigger={<Button variant="secondary" size="sm" className="max-sm:h-10">Add agent</Button>} />
        </div>
      </div>
      {error && <Notice tone="danger" className="mt-3">{error}</Notice>}
      {added && (
        <Notice tone="success" className="mt-3" title={`${added.restored ? "Brought back" : "Added"} ${added.name}`} action={<div className="flex flex-wrap gap-2"><CopyButton text={appInviteLink(added.code)} label="Copy link" /><button type="button" className={chip(false)} onClick={() => setAdded(null)}>Dismiss</button></div>}>
          Their code is <code className="rounded bg-surface px-1 text-ink">{added.code}</code>. Send them the link, and ask them to sign in here with the email you used.
        </Notice>
      )}
      <div className="mt-3"><DataTable data={data} columns={columns} initialSort={[{ id: "brought", desc: true }]} label="Agents" resetKey={String(showRemoved)} empty="No agents yet. Add the first one." /></div>
      <ConfirmDialog open={!!target} onOpenChange={(o) => !o && setTarget(null)} busy={toggle.isPending} title={`Remove ${target?.name ?? "this agent"}?`}
        body="They lose access to the dashboard and their link stops counting new signups. Their log and the people they brought stay, and you can bring them back later." action="Remove" onConfirm={() => target && toggle.mutate(target)} />
      <ChangeCodeDialog agent={recode} onOpenChange={(o) => !o && setRecode(null)} onChanged={() => refresh()} />
    </section>
  );
}

function Notes({ notes }: { notes: { id: string; agent?: string; text: string | null; day: string }[] }) {
  return (
    <section className={card} aria-label="Field notes">
      <h3 className="text-[15px] font-semibold text-ink">Field notes</h3>
      {notes.length === 0 ? <p className="mt-3 rounded-input border border-dashed border-line p-3 text-[13px] text-muted">No notes yet.</p> : (
        <ul className="mt-3 space-y-2">{notes.map((x) => (
          <li key={x.id} className="rounded-input border border-line p-3 text-[13px]"><p className="text-xs text-muted">{x.agent ? `${x.agent} · ` : ""}{x.day}</p><p className="mt-1 whitespace-pre-wrap break-words text-ink">{x.text}</p></li>
        ))}</ul>
      )}
    </section>
  );
}

function PostDraft({ d, talks, agents }: { d: PartnerStats; talks: number; agents: number }) {
  const start = useMemo(() => draftPost(d, { talks, agents }), [d, talks, agents]);
  const [text, setText] = useState<string | null>(null);
  const value = text ?? start;
  return (
    <section className={card} aria-label="X post draft">
      <div className="flex items-baseline justify-between gap-3"><h3 className="text-[15px] font-semibold text-ink">Draft X post</h3><span className={`tabular text-xs ${value.length > 280 ? "text-danger" : "text-muted"}`}>{value.length} / 280</span></div>
      <p className="mt-0.5 text-[13px] text-muted">Written from today&apos;s numbers. Edit it, copy it and post it yourself.</p>
      <label className="sr-only" htmlFor="post">Post text</label>
      <textarea id="post" className={`${field} mt-3 min-h-[120px]`} value={value} onChange={(e) => setText(e.target.value)} />
      <div className="mt-2 flex gap-2"><CopyButton text={value} label="Copy post" />{text !== null && text !== start && <button type="button" className={chip(false)} onClick={() => setText(null)}>Reset to today&apos;s numbers</button>}</div>
    </section>
  );
}

/* ---------- Agent ---------- */

function LinkCard({ code }: { code: string }) {
  const link = appInviteLink(code);
  return (
    <section className={`${card} flex flex-wrap items-center justify-between gap-3`} aria-label="Your link">
      <div className="min-w-0"><p className="text-xs text-muted">Your link. Everyone who joins with it counts as yours.</p><p className="mt-0.5 break-all text-[15px] font-medium text-ink">{link}</p></div>
      <div className="flex gap-2"><CopyButton text={link} label="Copy link" /><CopyButton text={code} label="Copy code" /></div>
    </section>
  );
}

function LogTab({ logs, refresh }: { logs: LogRow[]; refresh: () => void }) {
  const api = useApi();
  const [count, setCount] = useState("");
  const [day, setDay] = useState(today());
  const [note, setNote] = useState("");
  const send = useMutation({ mutationFn: (body: Record<string, unknown>) => api(`${API}/logs`, { method: "POST", body: JSON.stringify(body) }), onSuccess: () => refresh() });
  const del = useMutation({ mutationFn: (id: string) => api(`${API}/logs/${id}`, { method: "DELETE" }), onSuccess: () => refresh() });
  const err = send.isError ? (send.error instanceof ApiError ? send.error.message : "Could not save that. Try again.") : null;
  const columns = useMemo<ColumnDef<LogRow>[]>(() => [
    { accessorKey: "day", header: "Day", cell: ({ getValue }) => <span className="whitespace-nowrap text-muted">{String(getValue())}</span> },
    { id: "entry", header: "Entry", enableSorting: false, cell: ({ row: { original: l } }) => <span className="whitespace-pre-wrap break-words text-ink">{l.kind === "talk" ? `${n(l.count)} ${l.count === 1 ? "talk" : "talks"}` : l.text}</span> },
    { id: "del", header: () => <span className="sr-only">Delete</span>, enableSorting: false, meta: { right: true }, cell: ({ row: { original: l } }) => <button type="button" className={chip(false)} disabled={del.isPending} onClick={() => del.mutate(l.id)} aria-label={`Delete this entry from ${l.day}`}>Delete</button> },
  ], [del]);
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <section className={`${card} lg:col-span-2`} aria-label="Log your work">
        <h3 className="text-[15px] font-semibold text-ink">Log your work</h3>
        <form className="mt-3 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2" onSubmit={(e) => { e.preventDefault(); send.mutate({ kind: "talk", count: Number(count), day }, { onSuccess: () => setCount("") }); }}>
          <div><label className="text-sm font-medium text-ink" htmlFor="talks">Talks held</label><input id="talks" inputMode="numeric" className={`${field} mt-1`} placeholder="How many" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, "").slice(0, 3))} /></div>
          <div><label className="text-sm font-medium text-ink" htmlFor="talk-day">Day</label><input id="talk-day" type="date" max={today()} className={`${field} mt-1`} value={day} onChange={(e) => setDay(e.target.value)} /></div>
          <div className="min-[420px]:col-span-2"><Button type="submit" variant="secondary" block loading={send.isPending && send.variables?.kind === "talk"} disabled={!count || Number(count) < 1}>Log talks</Button></div>
        </form>
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ kind: "note", text: note, day: today() }, { onSuccess: () => setNote("") }); }}>
          <label className="text-sm font-medium text-ink" htmlFor="note">Field note</label>
          <textarea id="note" className={`${field} mt-1 min-h-[96px]`} placeholder="What did people ask or say?" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="mt-2 flex items-center justify-between gap-3"><span className="tabular text-xs text-muted">{note.length} / 1000</span><Button type="submit" variant="secondary" size="sm" loading={send.isPending && send.variables?.kind === "note"} disabled={!note.trim()}>Save note</Button></div>
        </form>
        {err && <Notice tone="danger" className="mt-3">{err}</Notice>}
      </section>
      <section className={`${card} lg:col-span-3`} aria-label="Your log">
        <h3 className="text-[15px] font-semibold text-ink">Your log</h3>
        <div className="mt-3"><DataTable data={logs} columns={columns} initialSort={[{ id: "day", desc: true }]} label="Your log" empty="Nothing logged yet." /></div>
      </section>
    </div>
  );
}

/* ---------- Frame ---------- */

const tabTrigger = "relative shrink-0 whitespace-nowrap px-3.5 py-3 text-sm font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 rounded-t-lg data-[state=active]:text-ink data-[state=active]:after:absolute data-[state=active]:after:inset-x-2 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:rounded-full data-[state=active]:after:bg-ink";

/** The page frame. Side padding follows the notch on phones, so nothing sits under the home bar or a rounded corner. */
export const Shell = ({ children }: { children: ReactNode }) => (
  <main className="mx-auto w-full max-w-app px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:py-10">{children}</main>
);

/** Tabs scroll sideways on a narrow screen instead of wrapping, and run edge to edge so the scroll feels natural. */
function TabBar({ items }: { items: [string, string][] }) {
  return (
    <Tabs.List aria-label="Sections" className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      {items.map(([v, l]) => <Tabs.Trigger key={v} value={v} className={tabTrigger}>{l}</Tabs.Trigger>)}
    </Tabs.List>
  );
}

/** Title on the left, the user pill on the right, on one row at every width. */
function Top({ d, agents, who, user, onSignOut }: { d: PartnerStats; agents: number; who: string; user: PillUser; onSignOut: () => void }) {
  const bits = [`Day ${d.day}`, `${n(agents)} ${agents === 1 ? "agent" : "agents"}`, MARKET].filter(Boolean);
  return (
    <header className="mb-4 flex items-start justify-between gap-3 sm:mb-5">
      <div className="min-w-0">
        <p className="mb-1 text-eyebrow uppercase text-muted">LearnIt Dataroom</p>
        <h1 className="truncate font-display text-[1.5rem] leading-tight tracking-[-0.025em] text-ink sm:text-[2rem]">{who}</h1>
        <p className="mt-1 text-[13px] text-muted sm:text-[15px]">{bits.join(" · ")}</p>
      </div>
      <UserPill user={user} onSignOut={onSignOut} />
    </header>
  );
}

const foot = <p className="mt-8 text-xs leading-relaxed text-muted">Signup numbers update every few minutes. Talks and notes update straight away.</p>;

/** The signed-in dashboard: the lead's view or an agent's, picked by what the server sent. */
export function Dashboard({ data, user, refresh, onSignOut }: { data: Data; user: { email: string | null }; refresh: () => void; onSignOut: () => void }) {
  if (data.role === "lead") {
    const live = data.board.filter((a) => a.active).length;
    const pill: PillUser = { name: user.email?.split("@")[0] || "Team lead", email: user.email, role: "lead" };
    return (
      <Shell>
        <Top d={data.stats} agents={live} who="Team dashboard" user={pill} onSignOut={onSignOut} />
        <Tabs.Root defaultValue="overview">
          <TabBar items={[["overview", "Overview"], ["agents", "Agents"], ["people", "People"], ["notes", "Notes and post"]]} />
          <Tabs.Content value="overview" className="mt-4 focus-visible:outline-none sm:mt-5"><Overview stats={data.stats} series={data.series} board={data.board} showTalks /></Tabs.Content>
          <Tabs.Content value="agents" className="mt-4 focus-visible:outline-none sm:mt-5"><AgentsTab rows={data.board} refresh={refresh} /></Tabs.Content>
          <Tabs.Content value="people" className="mt-4 focus-visible:outline-none sm:mt-5"><People d={data.stats} showAgent /></Tabs.Content>
          <Tabs.Content value="notes" className="mt-4 grid gap-4 focus-visible:outline-none sm:mt-5 lg:grid-cols-2"><Notes notes={data.notes} /><PostDraft d={data.stats} talks={data.talks} agents={live} /></Tabs.Content>
        </Tabs.Root>
        {foot}
      </Shell>
    );
  }
  const pill: PillUser = { name: data.me.name, email: user.email, role: "agent" };
  return (
    <Shell>
      <Top d={data.stats} agents={1} who={data.me.name} user={pill} onSignOut={onSignOut} />
      <div className="mb-4 sm:mb-5"><LinkCard code={data.me.code} /></div>
      <Tabs.Root defaultValue="overview">
        <TabBar items={[["overview", "Overview"], ["log", "Log"], ["people", "People"]]} />
        <Tabs.Content value="overview" className="mt-4 focus-visible:outline-none sm:mt-5"><Overview stats={data.stats} series={data.series} showTalks /></Tabs.Content>
        <Tabs.Content value="log" className="mt-4 focus-visible:outline-none sm:mt-5"><LogTab logs={data.logs} refresh={refresh} /></Tabs.Content>
        <Tabs.Content value="people" className="mt-4 focus-visible:outline-none sm:mt-5"><People d={data.stats} /></Tabs.Content>
      </Tabs.Root>
      {foot}
    </Shell>
  );
}
