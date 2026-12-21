"use client";
import { useQuery } from "@tanstack/react-query";
import { Download } from "@/components/icons";
import type { AdminPayout } from "@learnit/backend/handlers/adminPayout";
import { safeBatch, toPay } from "@learnit/backend/contestPayout";
import { ADDR, CHAIN_ID } from "@learnit/backend/chain";
import { Button } from "@/components/ui";
import { Sk } from "@/components/ui/Sk";
import { useAdminSession } from "@/components/admin/session";
import { AdminHeader, ErrorNote, shortAddr } from "@/components/admin/bits";
import { Card, CardHeader } from "@/components/admin/flat";

const n = (v: number) => v.toLocaleString("en", { maximumFractionDigits: 0 });
const dateText = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default function Payout() {
  const s = useAdminSession();
  const q = useQuery({
    queryKey: ["admin", "payout", s.session?.address, s.session?.issued],
    enabled: !!s.headers, staleTime: 30_000, gcTime: 0, retry: false,
    queryFn: async (): Promise<AdminPayout> => {
      const res = await fetch("/api/admin/payout", { headers: s.headers ?? undefined, cache: "no-store" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`);
      return res.json();
    },
  });
  const d = q.data;
  const pay = d ? toPay(d.winners.filter((w) => w.rank > 0)) : [];
  const owed = pay.reduce((t, w) => t + w.prizeG, 0);
  const short = d ? Math.max(0, owed - d.safeG) : 0;
  const open = d?.state === "open";
  const ready = open && pay.length > 0 && short === 0;

  const download = () => {
    if (!d) return;
    const file = safeBatch(ADDR.gd, pay, CHAIN_ID);
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `learnit-contest-${d.contest.start}.json` });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-12">
      <AdminHeader title="Contest payout" hint="Pay the winners straight to their LearnIt wallets from the Admin Safe." />
      <ErrorNote error={q.error} />
      {q.isLoading ? <Sk className="h-64 rounded-input" /> : d && (
        <>
          <p className="flex items-center gap-2.5 text-sm text-ink-2">
            <span className={`size-2 flex-none rounded-full ${open ? "bg-sage-600" : "bg-coral-600"}`} aria-hidden />
            {open ? `Contest ${dateText(d.contest.start)} to ${dateText(d.contest.end)} is closed. The prizes can be paid.` : `Opens on ${dateText(d.opens)}, once the last contest day has closed. Until then this is a preview of who qualified. Nobody is waited for: whoever qualified is paid.`}
          </p>

          <Card>
            <CardHeader title="Funds" description="The Safe pays, so it must hold the prizes before you sign." />
            <dl className="tabular mt-5 grid gap-6 sm:grid-cols-3">
              {([["To pay out", `${n(owed)} G$`, ""], ["Admin Safe holds", `${n(d.safeG)} G$`, ""], ["Still to add", `${n(short)} G$`, short > 0 ? "text-coral-600" : ""]] as const).map(([k, v, c]) => (
                <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className={`mt-1 font-mono text-2xl font-semibold ${c}`}>{v}</dd></div>
              ))}
            </dl>
            <p className="mt-4 break-all font-mono text-xs text-muted">Safe {d.safe}</p>
          </Card>

          <Card>
            <CardHeader title="Winners" description="Top 10 who qualified, checked on the chain just now. Anyone no longer verified or flagged is skipped and the next person moves up." />
            <ul className="mt-4">
              {d.winners.map((w, i) => (
                <li key={`${w.wallet}-${i}`} className="flex min-h-[52px] items-center justify-between gap-4 text-sm">
                  <span className="min-w-0">
                    <span className="font-semibold text-ink">{w.rank > 0 ? `${w.rank}. ` : ""}@{w.name}</span>
                    <span className="ml-3 font-mono text-xs text-muted">{shortAddr(w.wallet)}</span>
                  </span>
                  <span className="flex-none text-right">
                    {w.rank > 0 ? <span className="font-mono font-semibold text-ink">{n(w.prizeG)} G$</span> : null}
                    <span className={`ml-3 text-xs font-semibold ${w.paid ? "text-sage-700" : w.rank > 0 ? "text-muted" : "text-coral-600"}`}>
                      {w.paid ? "Paid" : w.rank > 0 ? "Verified" : !w.verified ? "Skipped, not verified" : "Skipped, flagged"}
                    </span>
                  </span>
                </li>
              ))}
              {d.winners.filter((w) => w.rank > 0).length < 10 && (
                <li className="py-3 text-sm text-muted">
                  {d.contest.ended
                    ? `Only ${d.winners.filter((w) => w.rank > 0).length} qualified, so only they are paid. The other places stay unpaid.`
                    : `${10 - d.winners.filter((w) => w.rank > 0).length} places are still open. They fill as more people qualify.`}
                </li>
              )}
            </ul>
          </Card>

          <div>
            <Button icon={Download} disabled={!ready} onClick={download}>Download Safe batch</Button>
            <p className="mt-3 max-w-prose text-sm text-muted">
              {!open ? "Available once the contest has closed."
                : pay.length === 0 ? "Everyone is already paid."
                : short > 0 ? `Add ${n(short)} G$ to the Safe first.`
                : `${pay.length} G$ transfers. Open it in the Safe app under Transaction Builder, review it and sign. Nothing moves until the signers approve.`}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
