"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import type { DayPoint } from "@learnit/backend/partnerRoles";
import type { PartnerStats } from "@learnit/backend/partner";
import type { BoardAgent } from "@learnit/backend/partnerRoles";

/**
 * Two hues, one meaning each, everywhere: blue is people (signups, the funnel), coral is talks. Both pass the palette check for colour-blind
 * readers (worst adjacent pair ΔE 18.8) and for contrast on white. Text never wears these colours; only marks do.
 */
export const PEOPLE = "#3d6bb3";
export const TALKS = "#d9775c";
const AXIS = { fontSize: 12, fill: "var(--muted)" } as const;

/** True on a phone-width screen. Charts use it to trade width for height, shorten labels and cut what will not fit. */
function useNarrow(max = 640) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width:${max}px)`);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [max]);
  return narrow;
}
const n = (v: number) => v.toLocaleString("en");
const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });

/** Shared tooltip: the value leads, the name follows, each row keyed by a short line in its series colour. */
function Tip({ active, payload, label, title }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; payload?: Record<string, unknown> }[]; label?: string; title?: (l: string, p: Record<string, unknown>) => string }) {
  if (!active || !payload?.length) return null;
  const head = title ? title(String(label ?? ""), payload[0]?.payload ?? {}) : String(label ?? "");
  return (
    <div className="rounded-input border border-line bg-surface px-3 py-2 text-[13px] shadow-raised">
      <p className="mb-1 text-xs text-muted">{head}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-ink">
          <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: p.color }} />
          <span className="tabular font-semibold">{n(Number(p.value ?? 0))}</span>
          <span className="text-muted">{p.name}</span>
        </p>
      ))}
    </div>
  );
}

/** A chart card: title and one line of context, a Chart/Table switch (every value stays reachable without hovering), then the plot. */
export function ChartCard({ title, hint, children, table, className = "" }: { title: string; hint?: string; children: ReactNode; table: ReactNode; className?: string }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const id = useId();
  return (
    <section className={`rounded-card border border-line bg-surface p-3.5 shadow-card sm:p-4 ${className}`} aria-labelledby={id}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0"><h3 id={id} className="text-[15px] font-semibold text-ink">{title}</h3>{hint && <p className="mt-0.5 text-[13px] text-muted">{hint}</p>}</div>
        <ToggleGroup.Root type="single" value={view} onValueChange={(v) => v && setView(v as "chart" | "table")} aria-label={`${title} view`} className="inline-flex shrink-0 rounded-full border border-line p-0.5 text-xs max-sm:order-last">
          {(["chart", "table"] as const).map((v) => (
            <ToggleGroup.Item key={v} value={v} className="rounded-full px-3 py-1.5 capitalize text-muted transition-colors sm:px-2.5 sm:py-1 data-[state=on]:bg-ink data-[state=on]:text-canvas focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15">{v}</ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      </div>
      <div className="mt-3">{view === "chart" ? children : <div className="max-h-[260px] overflow-auto">{table}</div>}</div>
    </section>
  );
}

function MiniTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-[13px]">
      <thead><tr className="text-left text-xs text-muted">{head.map((h, i) => <th key={h} scope="col" className={`sticky top-0 border-b border-line bg-surface py-1.5 font-medium ${i ? "pl-3 text-right" : "pr-3"}`}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, k) => <tr key={k}>{r.map((c, i) => <td key={i} className={`border-b border-line py-1.5 ${i ? "tabular pl-3 text-right" : "pr-3 text-ink"}`}>{typeof c === "number" ? n(c) : c}</td>)}</tr>)}</tbody>
    </table>
  );
}

/** Signups and talks per day, last 30 days. Two lines on one axis (both are counts per day), a crosshair, and one tooltip for both. */
export function ActivityChart({ series, showTalks = true }: { series: DayPoint[]; showTalks?: boolean }) {
  const narrow = useNarrow();
  return (
    <ChartCard
      title="Activity, last 30 days" hint={showTalks ? "People who signed up and talks logged, per day." : "People who signed up, per day."}
      table={<MiniTable head={["Day", "Signups", ...(showTalks ? ["Talks"] : [])]} rows={[...series].reverse().map((d) => [short(d.date), d.signups, ...(showTalks ? [d.talks] : [])])} />}
    >
      <div role="img" aria-label={`Line chart of signups${showTalks ? " and talks" : ""} per day for the last 30 days. Switch to Table for the numbers.`}>
        <ResponsiveContainer width="100%" height={narrow ? 210 : 240}>
          <LineChart data={series} margin={{ top: 8, right: narrow ? 6 : 12, bottom: 0, left: narrow ? -8 : -12 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeWidth={1} />
            <XAxis dataKey="date" tickFormatter={short} tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={narrow ? 44 : 28} />
            <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} width={narrow ? 36 : 44} />
            <Tooltip content={<Tip title={(l) => short(l)} />} cursor={{ stroke: "var(--line-strong)", strokeWidth: 1 }} />
            <Legend verticalAlign="top" align="right" height={28} iconType="plainline" formatter={(v) => <span className="text-[13px] text-ink-2">{v}</span>} />
            <Line type="monotone" dataKey="signups" name="Signups" stroke={PEOPLE} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} strokeLinecap="round" strokeLinejoin="round" />
            {showTalks && <Line type="monotone" dataKey="talks" name="Talks" stroke={TALKS} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} strokeLinecap="round" strokeLinejoin="round" />}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/** The funnel as horizontal bars from one baseline, one hue, each value at the bar's tip. The same step list feeds the stat tiles. */
export function FunnelChart({ steps, total }: { steps: [string, number][]; total: number }) {
  const narrow = useNarrow();
  const data = steps.map(([name, value]) => ({ name, value, pct: total ? Math.round((value / total) * 100) : 0 }));
  return (
    <ChartCard
      title="Where people stop" hint="How many of the people who signed up have done each step."
      table={<MiniTable head={["Step", "People", "% of signups"]} rows={data.map((d) => [d.name, d.value, `${d.pct}%`])} />}
    >
      <div role="img" aria-label={`Bar chart of the funnel: ${data.map((d) => `${d.name} ${d.value}`).join(", ")}.`}>
        <ResponsiveContainer width="100%" height={data.length * 44 + 8}>
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: narrow ? 40 : 48, bottom: 0, left: 0 }} barCategoryGap={12}>
            <XAxis type="number" hide domain={[0, Math.max(1, total)]} />
            <YAxis type="category" dataKey="name" tick={{ ...AXIS, fill: "var(--ink-2)", fontSize: narrow ? 12 : 13 }} tickLine={false} axisLine={false} width={narrow ? 94 : 112} />
            <Tooltip cursor={{ fill: "var(--sunken)" }} content={<Tip title={(l, p) => `${l} · ${p.pct}% of signups`} />} />
            <Bar dataKey="value" name="People" fill={PEOPLE} barSize={20} radius={[0, 4, 4, 0]} background={{ fill: "var(--sunken)", radius: 4 }}>
              <LabelList dataKey="value" position="right" formatter={(v) => n(Number(v))} style={{ fontSize: 13, fontWeight: 600, fill: "var(--ink)" }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/** Talks against signups for each agent. Two series, so a legend; the top eight by signups are plotted, everyone is in the table view. */
export function AgentChart({ board }: { board: BoardAgent[] }) {
  const narrow = useNarrow();
  const live = board.filter((a) => a.active);
  const top = [...live].sort((a, b) => b.brought - a.brought || b.talks - a.talks || a.name.localeCompare(b.name)).slice(0, narrow ? 5 : 8);
  const data = top.map((a) => ({ name: a.name.split(" ")[0].slice(0, narrow ? 6 : 12), full: a.name, signups: a.brought, talks: a.talks }));
  return (
    <ChartCard
      title="Agents compared" hint={live.length > top.length ? `Top ${top.length} of ${live.length} by signups. Everyone is in the table view.` : "Talks logged and people signed up, per agent."}
      table={<MiniTable head={["Agent", "Signups", "Talks"]} rows={live.map((a) => [a.name, a.brought, a.talks])} />}
    >
      {data.length === 0 ? <p className="rounded-input border border-dashed border-line p-3 text-[13px] text-muted">No active agents yet.</p> : (
        <div role="img" aria-label={`Grouped bar chart of signups and talks for ${data.length} agents. Switch to Table for the numbers.`}>
          <ResponsiveContainer width="100%" height={narrow ? 210 : 240}>
            <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: narrow ? -8 : -12 }} barGap={2} barCategoryGap="24%">
              <CartesianGrid vertical={false} stroke="var(--line)" strokeWidth={1} />
              <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--line)" }} interval={0} />
              <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} width={narrow ? 36 : 44} />
              <Tooltip cursor={{ fill: "var(--sunken)" }} content={<Tip title={(_l, p) => String(p.full ?? "")} />} />
              <Legend verticalAlign="top" align="right" height={28} iconType="rect" iconSize={10} formatter={(v) => <span className="text-[13px] text-ink-2">{v}</span>} />
              <Bar dataKey="signups" name="Signups" fill={PEOPLE} barSize={narrow ? 11 : 16} radius={[4, 4, 0, 0]} />
              <Bar dataKey="talks" name="Talks" fill={TALKS} barSize={narrow ? 11 : 16} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export type { PartnerStats };
