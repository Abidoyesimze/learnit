"use client";
import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Tabs from "@radix-ui/react-tabs";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import type { ColumnDef } from "@tanstack/react-table";
import { Check, Copy } from "@/components/icons";
import type { PartnerPerson, PartnerStats } from "@learnit/backend/partner";
import { draftPost } from "@learnit/backend/partnerPost";
import type { BoardAgent, DayPoint } from "@learnit/backend/partnerRoles";
import { Button, Notice, PageHeader, fieldClass } from "@/components/ui";
import { Sk } from "@/components/ui/Sk";
import { ActivityChart, AgentChart, FunnelChart } from "@/components/blocstreet/charts";
import { DataTable } from "@/components/blocstreet/DataTable";
import { DataroomSignIn, NotOnTeam } from "@/components/blocstreet/DataroomSignIn";
import { AddAgentDialog, ChangeCodeDialog, ConfirmDialog, Hint, RowMenu } from "@/components/blocstreet/overlays";
import { ApiError, useApi } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";
import { inviteLink } from "@/lib/referral";

const API = "/api/partners/blocstreet";
const MARKET = process.env.NEXT_PUBLIC_BLOCSTREET_MARKET || "";
const n = (v: number) => v.toLocaleString("en");

type Note = { id: string; agent: string; text: string | null; day: string; createdAt: string };
type LogRow = { id: string; kind: string; count: number; text: string | null; day: string; createdAt: string };
type LeadData = { role: "lead"; stats: PartnerStats; series: DayPoint[]; board: BoardAgent[]; talks: number; notes: Note[] };
type AgentData = { role: "agent"; me: { id: string; name: string; code: string; talks: number }; stats: PartnerStats; series: DayPoint[]; logs: LogRow[] };
type Data = LeadData | AgentData;

function ago(iso: string | null) {
  if (!iso) return "never";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}
const change = (now: number, prev: number) => (prev > 0 ? Math.round(((now - prev) / prev) * 100) : null);
const chip = (on: boolean) => `rounded-full border px-3 py-1 text-[13px] transition-colors duration-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 ${on ? "border-ink bg-ink text-canvas" : "border-line text-ink hover:bg-sunken"}`;
const today = () => new Date().toISOString().slice(0, 10);
const card = "rounded-card border border-line bg-surface p-4 shadow-card";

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
      <p className="tabular mt-1 text-2xl font-semibold tracking-[-0.02em] text-ink">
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
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {steps.map(([label, count], k) => <Tile key={label} label={label} value={n(count)} sub={k === 0 ? undefined : d.brought ? `${Math.round((count / d.brought) * 100)}% of signups` : "–"} />)}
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
const peopleColumns: ColumnDef<PartnerPerson>[] = [
  { accessorKey: "username", header: "Username", cell: ({ getValue }) => <span className="whitespace-nowrap text-ink">{String(getValue())}</span> },
  flag("verified", "Verified"), flag("claimed", "Claimed"), flag("lesson", "Lesson"), flag("voted", "Voted"),
  { id: "lastActive", header: "Last active", meta: { right: true }, accessorFn: (p) => (p.lastActive ? Date.parse(p.lastActive) : 0), cell: ({ row }) => <span className="whitespace-nowrap text-muted">{ago(row.original.lastActive)}</span> },
];

function People({ d }: { d: PartnerStats }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const rows = useMemo(() => d.people.filter((p) => (filter === "todo" ? !done(p) : filter === "done" ? done(p) : filter === "idle" ? idle(p) : true) && (!q.trim() || p.username.toLowerCase().includes(q.trim().toLowerCase()))), [d.people, filter, q]);
  return (
    <section className={card} aria-label="People">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="text-[15px] font-semibold text-ink">People</h3><p className="mt-0.5 text-[13px] text-muted">The four marks are: verified, claimed, lesson, voted.</p></div>
        <div><label htmlFor="people-q" className="sr-only">Search by username</label><input id="people-q" type="search" placeholder="Search username" className={`${fieldClass} !h-9 !w-48 !py-1.5 !text-[13px]`} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <ToggleGroup.Root type="single" value={filter} onValueChange={(v) => v && setFilter(v as Filter)} aria-label="Filter people" className="mt-3 flex flex-wrap gap-2">
        {FILTERS.map(([k, l]) => <ToggleGroup.Item key={k} value={k} className={`${chip(false)} data-[state=on]:border-ink data-[state=on]:bg-ink data-[state=on]:text-canvas`}>{l}</ToggleGroup.Item>)}
      </ToggleGroup.Root>
      <div className="mt-3">
        <DataTable data={rows} columns={peopleColumns} initialSort={[{ id: "lastActive", desc: true }]} label="People" resetKey={`${filter}|${q}`}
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
    { accessorKey: "name", header: "Agent", cell: ({ row: { original: a } }) => <div className={a.active ? "" : "text-muted"}><span className="block text-ink">{a.name}</span><span className="block text-xs text-muted">{a.email} · {STATUS[a.status]}</span></div> },
    { accessorKey: "code", header: "Code", cell: ({ getValue }) => <code className="rounded bg-sunken px-1.5 py-0.5 text-xs text-ink">{String(getValue())}</code> },
    { accessorKey: "talks", header: "Talks", meta: { right: true }, cell: ({ getValue }) => <span className="tabular">{n(Number(getValue()))}</span> },
    { accessorKey: "brought", header: "Signups", meta: { right: true }, cell: ({ getValue }) => <span className="tabular">{n(Number(getValue()))}</span> },
    { accessorKey: "fullyDone", header: "Fully done", meta: { right: true }, cell: ({ getValue }) => <span className="tabular">{n(Number(getValue()))}</span> },
    { id: "lastLogAt", header: "Last log", meta: { right: true }, accessorFn: (a) => (a.lastLogAt ? Date.parse(a.lastLogAt) : 0), cell: ({ row }) => <span className="whitespace-nowrap text-muted">{row.original.lastLogAt ? ago(row.original.lastLogAt) : "–"}</span> },
    {
      id: "actions", header: () => <span className="sr-only">Actions</span>, enableSorting: false, meta: { right: true },
      cell: ({ row: { original: a } }) => (
        <RowMenu label={`Actions for ${a.name}`} actions={[
          { label: "Copy link", disabled: !a.active, onSelect: () => navigator.clipboard?.writeText(inviteLink(a.code)) },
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
        <div className="flex items-center gap-3">
          {removed > 0 && <label className="flex items-center gap-2 text-[13px] text-muted"><input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} className="h-4 w-4 accent-[var(--ink)]" />Show removed ({removed})</label>}
          <AddAgentDialog onAdded={(r, name) => { setAdded({ name, code: r.code, restored: r.restored }); refresh(); }} trigger={<Button variant="secondary" size="sm">Add agent</Button>} />
        </div>
      </div>
      {error && <Notice tone="danger" className="mt-3">{error}</Notice>}
      {added && (
        <Notice tone="success" className="mt-3" title={`${added.restored ? "Brought back" : "Added"} ${added.name}`} action={<div className="flex flex-wrap gap-2"><CopyButton text={inviteLink(added.code)} label="Copy link" /><button type="button" className={chip(false)} onClick={() => setAdded(null)}>Dismiss</button></div>}>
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
      <textarea id="post" className={`${fieldClass} mt-3 min-h-[120px]`} value={value} onChange={(e) => setText(e.target.value)} />
      <div className="mt-2 flex gap-2"><CopyButton text={value} label="Copy post" />{text !== null && text !== start && <button type="button" className={chip(false)} onClick={() => setText(null)}>Reset to today&apos;s numbers</button>}</div>
    </section>
  );
}

/* ---------- Agent ---------- */

function LinkCard({ code }: { code: string }) {
  const link = inviteLink(code);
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
        <form className="mt-3 grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); send.mutate({ kind: "talk", count: Number(count), day }, { onSuccess: () => setCount("") }); }}>
          <div><label className="text-sm font-medium text-ink" htmlFor="talks">Talks held</label><input id="talks" inputMode="numeric" className={`${fieldClass} mt-1`} placeholder="How many" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, "").slice(0, 3))} /></div>
          <div><label className="text-sm font-medium text-ink" htmlFor="talk-day">Day</label><input id="talk-day" type="date" max={today()} className={`${fieldClass} mt-1`} value={day} onChange={(e) => setDay(e.target.value)} /></div>
          <div className="col-span-2"><Button type="submit" variant="secondary" block loading={send.isPending && send.variables?.kind === "talk"} disabled={!count || Number(count) < 1}>Log talks</Button></div>
        </form>
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ kind: "note", text: note, day: today() }, { onSuccess: () => setNote("") }); }}>
          <label className="text-sm font-medium text-ink" htmlFor="note">Field note</label>
          <textarea id="note" className={`${fieldClass} mt-1 min-h-[96px]`} placeholder="What did people ask or say?" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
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

/* ---------- Page ---------- */

const tabTrigger = "relative px-3.5 py-2.5 text-sm font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 rounded-t-lg data-[state=active]:text-ink data-[state=active]:after:absolute data-[state=active]:after:inset-x-2 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:rounded-full data-[state=active]:after:bg-ink";
const Shell = ({ children }: { children: ReactNode }) => <main className="mx-auto w-full max-w-app px-4 py-6 sm:py-10">{children}</main>;

function TabBar({ items }: { items: [string, string][] }) {
  return <Tabs.List aria-label="Sections" className="flex gap-1 overflow-x-auto border-b border-line">{items.map(([v, l]) => <Tabs.Trigger key={v} value={v} className={tabTrigger}>{l}</Tabs.Trigger>)}</Tabs.List>;
}

function Top({ d, agents, who, right }: { d: PartnerStats; agents: number; who: string; right?: ReactNode }) {
  const bits = [`Day ${d.day}`, `${n(agents)} ${agents === 1 ? "agent" : "agents"}`, MARKET].filter(Boolean);
  return <PageHeader eyebrow="LearnIt Dataroom" title={who} description={bits.join(" · ")} action={right} className="mb-5" />;
}

/** The Blocstreet dashboards. One address, two views: the team lead sees every agent, an agent sees only their own people and log. Sign-in is Privy. */
export default function BlocstreetPage() {
  const { ready, authenticated, login, logout } = useAuth();
  const api = useApi();
  const qc = useQueryClient();
  const { data, error, isLoading } = useQuery({
    queryKey: ["partner-blocstreet"], queryFn: () => api<Data>(API), enabled: ready && authenticated,
    retry: (count, e) => !(e instanceof ApiError && (e.status === 401 || e.status === 403)) && count < 2, refetchOnWindowFocus: false,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["partner-blocstreet"] });
  const signOut = <Button variant="outline" size="sm" onClick={() => logout()}>Sign out</Button>;

  if (!ready || (authenticated && isLoading)) return <Shell><div role="status" aria-busy="true" aria-label="Loading" className="space-y-6"><Sk className="h-8 w-48" /><Sk className="h-20 w-full" /><Sk className="h-64 w-full" /></div></Shell>;
  if (!authenticated) return <DataroomSignIn />;
  if (error instanceof ApiError && error.status === 403) return <NotOnTeam message={error.message} />;
  if (error || !data) return <Shell><Notice tone="danger" title="We could not load this page" action={<Button variant="outline" size="sm" onClick={() => refresh()}>Try again</Button>}>Check your connection, then try again.</Notice></Shell>;

  const foot = <p className="mt-8 text-xs text-muted">Signup numbers update every few minutes. Talks and notes update straight away.</p>;

  if (data.role === "lead") {
    const live = data.board.filter((a) => a.active).length;
    return (
      <Shell>
        <Top d={data.stats} agents={live} who="Team dashboard" right={signOut} />
        <Tabs.Root defaultValue="overview">
          <TabBar items={[["overview", "Overview"], ["agents", "Agents"], ["people", "People"], ["notes", "Notes and post"]]} />
          <Tabs.Content value="overview" className="mt-5 focus-visible:outline-none"><Overview stats={data.stats} series={data.series} board={data.board} showTalks /></Tabs.Content>
          <Tabs.Content value="agents" className="mt-5 focus-visible:outline-none"><AgentsTab rows={data.board} refresh={refresh} /></Tabs.Content>
          <Tabs.Content value="people" className="mt-5 focus-visible:outline-none"><People d={data.stats} /></Tabs.Content>
          <Tabs.Content value="notes" className="mt-5 grid gap-4 focus-visible:outline-none lg:grid-cols-2"><Notes notes={data.notes} /><PostDraft d={data.stats} talks={data.talks} agents={live} /></Tabs.Content>
        </Tabs.Root>
        {foot}
      </Shell>
    );
  }
  return (
    <Shell>
      <Top d={data.stats} agents={1} who={data.me.name} right={signOut} />
      <div className="mb-5"><LinkCard code={data.me.code} /></div>
      <Tabs.Root defaultValue="overview">
        <TabBar items={[["overview", "Overview"], ["log", "Log"], ["people", "People"]]} />
        <Tabs.Content value="overview" className="mt-5 focus-visible:outline-none"><Overview stats={data.stats} series={data.series} showTalks /></Tabs.Content>
        <Tabs.Content value="log" className="mt-5 focus-visible:outline-none"><LogTab logs={data.logs} refresh={refresh} /></Tabs.Content>
        <Tabs.Content value="people" className="mt-5 focus-visible:outline-none"><People d={data.stats} /></Tabs.Content>
      </Tabs.Root>
      {foot}
    </Shell>
  );
}
