"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AdminChat } from "@learnit/backend/handlers/adminChat";
import { Card, CardHeader } from "@/components/admin/flat";
import { Sk } from "@/components/ui/Sk";
import { Button } from "@/components/ui";
import { useAdminSession } from "./session";
import { useAdmin } from "./AdminProvider";
import { dayLabel } from "./bits";
import { BarChart, FilterMenu } from "./charts";
import { fmtGD } from "@learnit/backend/format";

const num = (n: number) => n.toLocaleString("en-GB");
/** G$ wei (a decimal string) as a number of G$, for the charts only. */
const g = (wei: string) => Number(wei) / 1e18;
const usd = (v: number) => `$${v < 1 ? v.toFixed(3) : v.toFixed(2)}`;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="tabular mt-1 truncate font-mono text-[26px] font-semibold tracking-[-0.02em] text-ink">{value}</dd>
      {hint && <dd className="mt-0.5 text-xs text-muted">{hint}</dd>}
    </div>
  );
}

/** A plain list of figures: the label on the left, the value on the right, every row the same height. */
function Rows({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div>
      <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      <dl className="tabular mt-1.5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex min-h-11 items-center justify-between gap-3"><dt className="text-sm text-ink-2">{k}</dt><dd className="font-mono text-[15px] font-semibold text-ink">{v}</dd></div>
        ))}
      </dl>
    </div>
  );
}

const SERIES = [["messages", "Messages"], ["day", "G$ per day"], ["total", "G$ running"]] as const;
type Series = (typeof SERIES)[number][0];

export function ChatUsageCard() {
  const s = useAdminSession();
  const admin = useAdmin();
  const [series, setSeries] = useState<Series>("messages");
  const q = useQuery({
    queryKey: ["admin", "chat", s.session?.address, s.session?.issued],
    enabled: !!s.headers, staleTime: 30_000, gcTime: 0, retry: false,
    queryFn: async (): Promise<AdminChat> => {
      const res = await fetch("/api/admin/chat", { headers: s.headers ?? undefined, cache: "no-store" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`);
      return res.json();
    },
  });
  // Without a signed sign-in the server refuses, so say so and offer the button, instead of leaving the card out.
  if (!s.headers) {
    return (
      <Card>
        <CardHeader title="AI chat" description="Last 30 days, UTC. Cost comes from logged tokens." />
        <div className="mt-4 grid justify-items-start gap-3">
          <p className="text-sm text-muted">Sign in with your admin wallet to see AI usage.{s.error ? ` ${s.error}` : ""}</p>
          {admin.address
            ? <Button size="sm" loading={s.signing} onClick={() => void s.signIn()}>Sign to see AI usage</Button>
            : <Button variant="outline" size="sm" loading={admin.connecting} onClick={admin.connect} disabled={!admin.hasInjected}>Connect admin wallet</Button>}
        </div>
      </Card>
    );
  }
  const d = q.data;
  return (
    <Card>
      <CardHeader title="AI chat" description="Last 30 days, UTC. Cost comes from logged tokens." />
      {q.isLoading ? <div className="mt-4 grid gap-3">{[0, 1].map((i) => <Sk key={i} className="h-12 rounded-input" />)}</div>
        : !d ? <p className="mt-4 text-sm text-muted">Chat usage is unavailable right now.</p> : (
        <>
          <dl className="tabular mt-5 grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4">
            <Stat label="Messages" value={num(d.totals.messages30d)} hint={`${num(d.totals.messagesAll)} ever`} />
            <Stat label="People" value={num(d.totals.people30d)} hint={`${num(d.totals.peopleAll)} ever`} />
            <Stat label="AI cost" value={d.cost ? usd(d.cost.costUsd30d) : "n/a"} hint={d.cost ? `${usd(d.cost.avgCostPerReplyUsd)} a reply, ${usd(d.cost.costUsdAll)} ever` : "Run db:push to start logging"} />
            <Stat label="Refunded" value={num(d.totals.refunds30d)} hint="the AI did not answer" />
          </dl>

          <div className="mt-8">
            <div className="flex justify-end"><FilterMenu value={series} onChange={setSeries} options={SERIES} label="Chart" /></div>
            <div className="mt-4">
              {series === "messages" && <BarChart values={d.days.map((x) => x.messages)} labels={d.days.map((x) => dayLabel(x.date))} format={(v) => `${num(v)} messages`} caption="messages" height={140} />}
              {series === "day" && <BarChart values={d.spent.days.map((x) => g(x.wei))} labels={d.spent.days.map((x) => dayLabel(x.date))} format={(v) => `${num(v)} G$`} caption="G$ spent each day" height={140} />}
              {series === "total" && <BarChart values={d.spent.days.map((x) => g(x.total))} labels={d.spent.days.map((x) => dayLabel(x.date))} format={(v) => `${num(v)} G$`} caption="G$ spent in total" height={140} />}
            </div>
          </div>

          <div className="mt-10 grid gap-10 lg:grid-cols-2 lg:gap-14">
            <Rows title="Credit sales" rows={[
              ["G$ spent, 30 days", `${fmtGD(d.spent.totalWei30d, 0)} G$`],
              ["Purchases, 30 days", `${num(d.spent.purchases30d)} by ${num(d.spent.buyers30d)} people`],
              ["Average pack", `${fmtGD(d.spent.avgWei, 0)} G$`],
              ["G$ spent, all time", `${fmtGD(d.spent.totalWei, 0)} G$`],
              ["Purchases, all time", `${num(d.spent.purchases)} by ${num(d.spent.buyers)} people`],
            ]} />
            <Rows title="Credits" rows={[
              ["Packs bought", num(d.totals.purchases)],
              ["Free trials given", num(d.totals.trialsGiven)],
              ["Credits held, not yet used", num(d.totals.creditsHeld)],
              ["People with credits", num(d.totals.holders)],
            ]} />
          </div>
        </>
      )}
    </Card>
  );
}
