"use client";
import { useQuery } from "@tanstack/react-query";
import type { AdminChat } from "@learnit/backend/handlers/adminChat";
import { Card, CardHeader } from "@/components/ui";
import { Sk } from "@/components/ui/Sk";
import { useAdminSession } from "./session";
import { dayLabel } from "./bits";
import { BarChart } from "./charts";

const num = (n: number) => n.toLocaleString("en-GB");
const usd = (v: number) => `$${v < 1 ? v.toFixed(3) : v.toFixed(2)}`;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] font-medium text-muted">{label}</dt>
      <dd className="tabular mt-1 truncate text-xl font-semibold tracking-[-0.02em] text-ink">{value}</dd>
      {hint && <dd className="mt-0.5 text-xs text-muted">{hint}</dd>}
    </div>
  );
}

/** AI chat use and real cost, from the usage log. Shown only to a signed-in admin wallet, so it asks nothing of anyone else. */
export function ChatUsageCard() {
  const s = useAdminSession();
  const q = useQuery({
    queryKey: ["admin", "chat", s.session?.address, s.session?.issued],
    enabled: !!s.headers, staleTime: 30_000, gcTime: 0, retry: false,
    queryFn: async (): Promise<AdminChat> => {
      const res = await fetch("/api/admin/chat", { headers: s.headers ?? undefined, cache: "no-store" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`);
      return res.json();
    },
  });
  if (!s.headers) return null;
  const d = q.data;
  return (
    <Card className="p-4">
      <CardHeader title="AI chat" description="Messages, people and what the replies cost. Cost comes from logged tokens." />
      {q.isLoading ? <div className="mt-3 grid gap-3">{[0, 1].map((i) => <Sk key={i} className="h-12 rounded-input" />)}</div>
        : !d ? <p className="mt-4 text-sm text-muted">Chat usage is unavailable right now.</p> : (
        <>
          <dl className="tabular mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Messages, 30 days" value={num(d.totals.messages30d)} hint={`${num(d.totals.messagesAll)} ever`} />
            <Stat label="People, 30 days" value={num(d.totals.people30d)} hint={`${num(d.totals.peopleAll)} ever`} />
            <Stat label="AI cost, 30 days" value={d.cost ? usd(d.cost.costUsd30d) : "n/a"}
              hint={d.cost ? `${usd(d.cost.avgCostPerReplyUsd)} a reply, ${usd(d.cost.costUsdAll)} ever` : "Run db:push to start logging"} />
            <Stat label="Refunded, 30 days" value={num(d.totals.refunds30d)} hint="the AI did not answer" />
          </dl>
          <div className="mt-4"><BarChart values={d.days.map((x) => x.messages)} labels={d.days.map((x) => dayLabel(x.date))} format={(v) => `${num(v)} messages`} caption="messages" height={120} /></div>
          <dl className="tabular mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Packs bought" value={num(d.totals.purchases)} />
            <Stat label="Free trials given" value={num(d.totals.trialsGiven)} />
            <Stat label="Credits held" value={num(d.totals.creditsHeld)} hint="not yet used" />
            <Stat label="People with credits" value={num(d.totals.holders)} />
          </dl>
        </>
      )}
    </Card>
  );
}
