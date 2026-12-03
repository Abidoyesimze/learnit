"use client";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "@/components/icons";
import type { PartnerStats } from "@learnit/backend/partner";
import { draftPost } from "@learnit/backend/partnerPost";
import { sortBoard, type BoardAgent, type SortKey } from "@learnit/backend/partnerRoles";
import { Button, Notice, PageHeader, fieldClass } from "@/components/ui";
import { Sk } from "@/components/ui/Sk";
import { ApiError, useApi } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";
import { inviteLink } from "@/lib/referral";

const API = "/api/partners/blocstreet";
const PAGE = 50;
const MARKET = process.env.NEXT_PUBLIC_BLOCSTREET_MARKET || "";
const n = (v: number) => v.toLocaleString("en");

type Note = { id: string; agent: string; text: string | null; day: string; createdAt: string };
type LogRow = { id: string; kind: string; count: number; text: string | null; day: string; createdAt: string };
type LeadData = { role: "lead"; stats: PartnerStats; board: BoardAgent[]; talks: number; notes: Note[] };
type AgentData = { role: "agent"; me: { id: string; name: string; code: string | null; talks: number }; stats: PartnerStats; logs: LogRow[] };
type Data = LeadData | AgentData;

/** "today", "yesterday", "3 days ago", or "never". */
function ago(iso: string | null) {
  if (!iso) return "never";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}
const change = (now: number, prev: number) => (prev > 0 ? Math.round(((now - prev) / prev) * 100) : null);
const chip = (on: boolean) => `rounded-full border px-3 py-1 text-[13px] transition-colors duration-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 ${on ? "border-ink bg-ink text-canvas" : "border-line text-ink hover:bg-sunken"}`;
const today = () => new Date().toISOString().slice(0, 10);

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

/** Copies text, and shows "Copied" for two seconds. If the browser refuses, the text is on screen to copy by hand. */
function CopyButton({ text, label = "Copy", className = "" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={`${chip(false)} inline-flex items-center gap-1.5 ${className}`} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* the text is on screen */ }
    }}>
      {done ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}{done ? "Copied" : label}
    </button>
  );
}

/** The funnel steps, defined once. The top cards and the bars both read this list, so a number can never differ between them. */
const stepsOf = (d: PartnerStats): [string, number][] => [["Signed up", d.funnel.signedUp], ["Verified", d.funnel.verified], ["Claimed G$", d.funnel.claimed], ["Passed a lesson", d.funnel.lesson], ["Voted", d.funnel.voted]];

function Header({ d, agents, who }: { d: PartnerStats; agents: number; who: string }) {
  const bits = [`Day ${d.day}`, `${n(agents)} ${agents === 1 ? "agent" : "agents"}`, MARKET].filter(Boolean);
  return <PageHeader eyebrow="LearnIt × Blocstreet" title={who} description={bits.join(" · ")} />;
}

function Cards({ d }: { d: PartnerStats }) {
  return (
    <section className="mt-6" aria-label="Key numbers">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stepsOf(d).map(([label, count]) => (
          <li key={label} className="rounded-input border border-line bg-surface p-4"><Stat label={label} value={n(count)} /></li>
        ))}
      </ul>
      {d.brought === 0 && <p className="mt-3 rounded-input border border-dashed border-line p-3 text-[13px] text-muted">Nothing yet. This fills in as people sign up with an agent&apos;s link.</p>}
      <p className="mt-3 text-[13px] text-muted">Fully done means verified with GoodDollar, claimed G$ UBI, passed a lesson and voted for LearnIt. {n(d.fullyDone)} so far, goal {n(d.goal)}.</p>
    </section>
  );
}

function Funnel({ d }: { d: PartnerStats }) {
  return (
    <section className="mt-8" aria-label="How far people get">
      <h2 className="text-[15px] font-semibold text-ink">How far people get</h2>
      <ul className="mt-3 space-y-3.5">
        {stepsOf(d).map(([label, count]) => (
          <li key={label}>
            <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-ink">{label}</span><span className="tabular font-semibold text-ink">{n(count)}</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-sunken" aria-hidden><div className="h-full rounded-full bg-sage-600" style={{ width: `${d.brought ? Math.round((count / d.brought) * 100) : 0}%` }} /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Engagement({ d }: { d: PartnerStats }) {
  const e = d.engagement;
  return (
    <section className="mt-8" aria-label="Are people sticking around">
      <h2 className="text-[15px] font-semibold text-ink">Are people sticking around?</h2>
      <p className="mt-1 text-[13px] text-muted">This week, compared with last week. Came back means a lesson more than a week after signing up.</p>
      <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Active this week" value={n(e.activeWeek)} delta={change(e.activeWeek, e.activePrevWeek)} />
        <Stat label="Lessons passed" value={n(e.lessonsPassed)} />
        <Stat label="Came back after a week" value={e.cameBackPct === null ? "–" : String(e.cameBackPct)} unit={e.cameBackPct === null ? undefined : "%"} />
        <Stat label="Learning time this week" value={n(Math.round(e.hoursWeek))} unit="h" delta={change(e.hoursWeek, e.hoursPrevWeek)} />
      </div>
    </section>
  );
}

function People({ d }: { d: PartnerStats }) {
  const [filter, setFilter] = useState<"all" | "todo" | "idle" | "done">("all");
  const [shown, setShown] = useState(PAGE);
  const people = useMemo(() => d.people.filter((p) => {
    const done = p.verified && p.claimed && p.lesson && p.voted;
    if (filter === "todo") return !done;
    if (filter === "done") return done;
    if (filter === "idle") return !p.lastActive || Date.now() - new Date(p.lastActive).getTime() >= 7 * 86_400_000;
    return true;
  }), [d.people, filter]);
  const set = (f: typeof filter) => { setFilter(f); setShown(PAGE); };
  return (
    <section className="mt-8" aria-label="People">
      <h2 className="text-[15px] font-semibold text-ink">People</h2>
      <p className="mt-1 text-[13px] text-muted">Newest first. The four marks are: verified, claimed, lesson, voted.</p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter people">
        {([["all", "Everyone"], ["todo", "Not done yet"], ["idle", "Inactive a week or more"], ["done", "Fully onboarded"]] as const).map(([k, l]) => (
          <button key={k} type="button" className={chip(filter === k)} aria-pressed={filter === k} onClick={() => set(k)}>{l}</button>
        ))}
      </div>
      {d.people.length === 0 ? <p className="mt-3 rounded-input border border-dashed border-line p-3 text-[13px] text-muted">No one yet. People show up here, by username, once they sign up.</p> : people.length === 0 ? <p className="mt-3 text-[13px] text-muted">No one matches that filter.</p> : (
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
  );
}

/* ---------- Lead ---------- */

const STATUS: Record<BoardAgent["status"], string> = { active: "Active", invited: "Waiting for first sign-in", "no-code": "Needs a username", removed: "Removed" };

function AgentBoard({ rows, onChanged }: { rows: BoardAgent[]; onChanged: () => void }) {
  const api = useApi();
  const [key, setKey] = useState<SortKey>("name");
  const [dir, setDir] = useState<"asc" | "desc">("asc");
  const [showRemoved, setShowRemoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sorted = useMemo(() => sortBoard(rows.filter((r) => showRemoved || r.active), key, dir), [rows, key, dir, showRemoved]);
  const sortBy = (k: SortKey) => { if (k === key) setDir((d) => (d === "asc" ? "desc" : "asc")); else { setKey(k); setDir(k === "name" ? "asc" : "desc"); } };
  const toggle = useMutation({
    mutationFn: (a: BoardAgent) => api(`${API}/agents/${a.id}`, a.active ? { method: "DELETE" } : { method: "PATCH", body: JSON.stringify({ active: true }) }),
    onSuccess: () => { setError(null); onChanged(); },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not change that agent."),
  });
  const th = (k: SortKey, label: string, right = false) => (
    <th scope="col" aria-sort={k === key ? (dir === "asc" ? "ascending" : "descending") : "none"} className={`border-b border-line py-1.5 pr-3 font-medium ${right ? "text-right" : ""}`}>
      <button type="button" onClick={() => sortBy(k)} className="rounded px-0.5 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15">{label}{k === key ? (dir === "asc" ? " ↑" : " ↓") : ""}</button>
    </th>
  );
  const removed = rows.filter((r) => !r.active).length;
  return (
    <section className="mt-8" aria-label="Agents">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink">Agent board</h2>
        {removed > 0 && <button type="button" className="text-[13px] text-muted underline underline-offset-2" onClick={() => setShowRemoved((s) => !s)}>{showRemoved ? "Hide" : "Show"} removed ({removed})</button>}
      </div>
      <p className="mt-1 text-[13px] text-muted">Talks are what each agent logs. Signups are people who joined with their link. Click a heading to sort.</p>
      {error && <Notice tone="danger" className="mt-3">{error}</Notice>}
      {sorted.length === 0 ? <p className="mt-3 rounded-input border border-dashed border-line p-3 text-[13px] text-muted">No agents yet. Add the first one below.</p> : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-xs text-muted">
              {th("name", "Agent")}{th("talks", "Talks", true)}{th("brought", "Signups", true)}{th("fullyDone", "Fully done", true)}{th("lastLogAt", "Last log", true)}
              <th scope="col" className="border-b border-line py-1.5 pl-3 text-right font-medium">Link</th>
              <th scope="col" className="border-b border-line py-1.5 pl-3"><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>{sorted.map((a) => (
              <tr key={a.id} className={a.active ? "" : "text-muted"}>
                <td className="border-b border-line py-2.5 pr-3"><span className="block text-ink">{a.name}</span><span className="block text-xs text-muted">{a.email} · {STATUS[a.status]}</span></td>
                <td className="tabular border-b border-line py-2.5 pr-3 text-right">{n(a.talks)}</td>
                <td className="tabular border-b border-line py-2.5 pr-3 text-right">{n(a.brought)}</td>
                <td className="tabular border-b border-line py-2.5 pr-3 text-right">{n(a.fullyDone)}</td>
                <td className="whitespace-nowrap border-b border-line py-2.5 pr-3 text-right text-muted">{a.lastLogAt ? ago(a.lastLogAt) : "–"}</td>
                <td className="border-b border-line py-2.5 pl-3 text-right">{a.code && a.active ? <CopyButton text={inviteLink(a.code)} label="Copy link" /> : <span className="text-xs text-muted">–</span>}</td>
                <td className="border-b border-line py-2.5 pl-3 text-right">
                  <button type="button" disabled={toggle.isPending} onClick={() => { if (!a.active || window.confirm(`Remove ${a.name}? They lose access. Their log and the people they brought stay.`)) toggle.mutate(a); }} className={`${chip(false)} disabled:opacity-50`}>{a.active ? "Remove" : "Bring back"}</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function AddAgent({ onChanged }: { onChanged: () => void }) {
  const api = useApi();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const add = useMutation({
    mutationFn: () => api<{ id: string; restored: boolean }>(`${API}/agents`, { method: "POST", body: JSON.stringify({ name, email }) }),
    onSuccess: () => { setName(""); setEmail(""); onChanged(); },
  });
  return (
    <section className="mt-8" aria-label="Add an agent">
      <h2 className="text-[15px] font-semibold text-ink">Add an agent</h2>
      <p className="mt-1 text-[13px] text-muted">Use the email they will sign in with. After their first sign-in they get a personal link to share.</p>
      <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); if (name.trim() && email.trim()) add.mutate(); }}>
        <label className="sr-only" htmlFor="agent-name">Name</label>
        <input id="agent-name" className={fieldClass} placeholder="Name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        <label className="sr-only" htmlFor="agent-email">Email</label>
        <input id="agent-email" type="email" className={fieldClass} placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        <Button type="submit" variant="secondary" loading={add.isPending} disabled={!name.trim() || !email.trim()}>Add</Button>
      </form>
      {add.isError && <Notice tone="danger" className="mt-3">{add.error instanceof Error ? add.error.message : "Could not add that agent."}</Notice>}
      {add.isSuccess && <p className="mt-3 text-[13px] text-sage-700" role="status">{add.data.restored ? "Brought back." : "Added."} Ask them to sign in at this page with that email.</p>}
    </section>
  );
}

function FieldNotes({ notes, title = "Field notes" }: { notes: { id: string; agent?: string; text: string | null; day: string }[]; title?: string }) {
  return (
    <section className="mt-8" aria-label={title}>
      <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
      {notes.length === 0 ? <p className="mt-3 rounded-input border border-dashed border-line p-3 text-[13px] text-muted">No notes yet.</p> : (
        <ul className="mt-3 space-y-2">{notes.map((x) => (
          <li key={x.id} className="rounded-input border border-line bg-surface p-3 text-[13px]">
            <p className="text-xs text-muted">{x.agent ? `${x.agent} · ` : ""}{x.day}</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-ink">{x.text}</p>
          </li>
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
    <section className="mt-8" aria-label="X post draft">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink">Draft X post</h2>
        <span className={`tabular text-xs ${value.length > 280 ? "text-danger" : "text-muted"}`}>{value.length} / 280</span>
      </div>
      <p className="mt-1 text-[13px] text-muted">Written from today&apos;s numbers. Edit it, then copy it and post it yourself.</p>
      <label className="sr-only" htmlFor="post">Post text</label>
      <textarea id="post" className={`${fieldClass} mt-3 min-h-[110px]`} value={value} onChange={(e) => setText(e.target.value)} />
      <div className="mt-2 flex gap-2">
        <CopyButton text={value} label="Copy post" />
        {text !== null && text !== start && <button type="button" className={chip(false)} onClick={() => setText(null)}>Reset to today&apos;s numbers</button>}
      </div>
    </section>
  );
}

function LeadView({ d, refresh }: { d: LeadData; refresh: () => void }) {
  const live = d.board.filter((a) => a.active).length;
  return (
    <>
      <Header d={d.stats} agents={live} who="Team dashboard" />
      <Cards d={d.stats} />
      <Funnel d={d.stats} />
      <AgentBoard rows={d.board} onChanged={refresh} />
      <AddAgent onChanged={refresh} />
      <Engagement d={d.stats} />
      <FieldNotes notes={d.notes} />
      <PostDraft d={d.stats} talks={d.talks} agents={live} />
      <People d={d.stats} />
    </>
  );
}

/* ---------- Agent ---------- */

function LinkCard({ code }: { code: string | null }) {
  if (!code) return <Notice tone="info" title="Pick a username first" className="mt-6">Your link uses your LearnIt username. Open the app, choose a username in your profile, then come back here.</Notice>;
  const link = inviteLink(code);
  return (
    <section className="mt-6 rounded-input border border-line bg-surface p-4" aria-label="Your link">
      <p className="text-xs text-muted">Your link. Everyone who joins with it counts as yours.</p>
      <p className="mt-1 break-all text-[15px] font-medium text-ink">{link}</p>
      <div className="mt-3 flex gap-2"><CopyButton text={link} label="Copy link" /><CopyButton text={code} label="Copy code" /></div>
    </section>
  );
}

function LogForms({ onChanged }: { onChanged: () => void }) {
  const api = useApi();
  const [count, setCount] = useState("");
  const [day, setDay] = useState(today());
  const [note, setNote] = useState("");
  const send = useMutation({
    mutationFn: (body: Record<string, unknown>) => api(`${API}/logs`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => onChanged(),
  });
  const err = send.isError ? (send.error instanceof ApiError ? send.error.message : "Could not save that. Try again.") : null;
  return (
    <section className="mt-8" aria-label="Log your work">
      <h2 className="text-[15px] font-semibold text-ink">Log your work</h2>
      <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); send.mutate({ kind: "talk", count: Number(count), day }, { onSuccess: () => setCount("") }); }}>
        <div><label className="text-sm font-medium text-ink" htmlFor="talks">Talks held</label><input id="talks" inputMode="numeric" className={`${fieldClass} mt-1`} placeholder="How many" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, "").slice(0, 3))} /></div>
        <div><label className="text-sm font-medium text-ink" htmlFor="talk-day">Day</label><input id="talk-day" type="date" max={today()} className={`${fieldClass} mt-1`} value={day} onChange={(e) => setDay(e.target.value)} /></div>
        <div className="self-end"><Button type="submit" variant="secondary" block loading={send.isPending && send.variables?.kind === "talk"} disabled={!count || Number(count) < 1}>Log talks</Button></div>
      </form>
      <form className="mt-4" onSubmit={(e) => { e.preventDefault(); send.mutate({ kind: "note", text: note, day: today() }, { onSuccess: () => setNote("") }); }}>
        <label className="text-sm font-medium text-ink" htmlFor="note">Field note</label>
        <textarea id="note" className={`${fieldClass} mt-1 min-h-[96px]`} placeholder="What did people ask or say?" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="mt-2 flex items-center justify-between gap-3"><span className="tabular text-xs text-muted">{note.length} / 1000</span><Button type="submit" variant="secondary" loading={send.isPending && send.variables?.kind === "note"} disabled={!note.trim()}>Save note</Button></div>
      </form>
      {err && <Notice tone="danger" className="mt-3">{err}</Notice>}
    </section>
  );
}

function MyLog({ logs, onChanged }: { logs: LogRow[]; onChanged: () => void }) {
  const api = useApi();
  const del = useMutation({ mutationFn: (id: string) => api(`${API}/logs/${id}`, { method: "DELETE" }), onSuccess: () => onChanged() });
  return (
    <section className="mt-8" aria-label="Your log">
      <h2 className="text-[15px] font-semibold text-ink">Your log</h2>
      {logs.length === 0 ? <p className="mt-3 rounded-input border border-dashed border-line p-3 text-[13px] text-muted">Nothing logged yet.</p> : (
        <ul className="mt-3 space-y-2">{logs.slice(0, 50).map((l) => (
          <li key={l.id} className="flex items-start justify-between gap-3 rounded-input border border-line bg-surface p-3 text-[13px]">
            <div className="min-w-0"><p className="text-xs text-muted">{l.day}</p><p className="mt-1 whitespace-pre-wrap break-words text-ink">{l.kind === "talk" ? `${n(l.count)} ${l.count === 1 ? "talk" : "talks"}` : l.text}</p></div>
            <button type="button" className={chip(false)} disabled={del.isPending} onClick={() => del.mutate(l.id)} aria-label={`Delete this entry from ${l.day}`}>Delete</button>
          </li>
        ))}</ul>
      )}
    </section>
  );
}

function AgentView({ d, refresh }: { d: AgentData; refresh: () => void }) {
  return (
    <>
      <Header d={d.stats} agents={1} who={d.me.name} />
      <LinkCard code={d.me.code} />
      <Cards d={d.stats} />
      <p className="tabular mt-3 text-[13px] text-muted">{n(d.me.talks)} {d.me.talks === 1 ? "talk" : "talks"} logged.</p>
      <Funnel d={d.stats} />
      <LogForms onChanged={refresh} />
      <MyLog logs={d.logs} onChanged={refresh} />
      <Engagement d={d.stats} />
      <People d={d.stats} />
    </>
  );
}

/* ---------- Page ---------- */

const Shell = ({ children }: { children: React.ReactNode }) => <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">{children}</main>;

/** The Blocstreet dashboards. One address, two views: the team lead sees every agent, an agent sees only their own people and log. Sign-in is Privy. */
export default function BlocstreetPage() {
  const { ready, authenticated, login, logout } = useAuth();
  const api = useApi();
  const qc = useQueryClient();
  const { data, error, isLoading } = useQuery({
    queryKey: ["partner-blocstreet"],
    queryFn: () => api<Data>(API),
    enabled: ready && authenticated,
    retry: (count, e) => !(e instanceof ApiError && (e.status === 401 || e.status === 403)) && count < 2,
    refetchOnWindowFocus: false,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["partner-blocstreet"] });

  if (!ready || (authenticated && isLoading)) return <Shell><div role="status" aria-busy="true" aria-label="Loading" className="space-y-6"><Sk className="h-8 w-48" /><Sk className="h-20 w-full" /><Sk className="h-40 w-full" /></div></Shell>;
  if (!authenticated) {
    return (
      <Shell>
        <PageHeader eyebrow="LearnIt × Blocstreet" title="Field dashboard" description="For the Blocstreet team and its agents. Sign in with the email your lead added." />
        <div className="mt-6"><Button variant="secondary" onClick={() => login()}>Sign in</Button></div>
      </Shell>
    );
  }
  if (error instanceof ApiError && error.status === 403) {
    return (
      <Shell>
        <PageHeader eyebrow="LearnIt × Blocstreet" title="Field dashboard" />
        <Notice tone="info" title="You are not on the team yet" className="mt-6" action={<Button variant="outline" size="sm" onClick={() => logout()}>Sign in with another email</Button>}>{error.message}</Notice>
      </Shell>
    );
  }
  if (error || !data) {
    return (
      <Shell>
        <Notice tone="danger" title="We could not load this page" action={<Button variant="outline" size="sm" onClick={() => refresh()}>Try again</Button>}>Check your connection, then try again.</Notice>
      </Shell>
    );
  }
  return (
    <Shell>
      {data.role === "lead" ? <LeadView d={data} refresh={refresh} /> : <AgentView d={data} refresh={refresh} />}
      <p className="mt-10 text-xs text-muted">Signup numbers update every few minutes. Talks and notes update straight away. <button type="button" className="underline underline-offset-2" onClick={() => logout()}>Sign out</button></p>
    </Shell>
  );
}
