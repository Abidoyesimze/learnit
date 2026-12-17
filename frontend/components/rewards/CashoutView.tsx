"use client";
import { Coin3D } from "@/components/art/Objects";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { RewardsTabs } from "@/components/RewardsTabs";
import { Badge, ButtonLink, GMark, PageHeader } from "@/components/ui";
import { Sk } from "@/components/ui/Sk";
import { fmtGD } from "@learnit/backend/format";
import { compactG } from "./compactG";
import { heroSize } from "./heroSize";

export type CashOutRow = { id: string; status: string; amountG: string; receive: { naira: number }; createdAt: string };
const STATUS_LABEL: Record<string, string> = { paid: "Paid", sent: "Sent", pending: "Pending", failed: "Failed", refunded: "Refunded", expired: "Expired" };
const STATUS_TONE = { paid: "sage", failed: "coral", refunded: "coral", expired: "outline" } as const;

type Props = {
  balance: bigint | null;
  loading: boolean;
  minWei: bigint;
  /** What the whole balance pays out in naira right now, if a quote is in. */
  naira: number | null;
  /** The GoodCash cash-out button, which opens their own secure flow. */
  action: ReactNode;
  history: CashOutRow[];
};

/**
 * The Cash out page, from props only (the GoodCash hooks stay in the page). One number and one action. Under the minimum the
 * action is replaced by how far off the person is, so the page says what to do next instead of explaining the rule.
 */
export function CashoutView({ balance, loading, minWei, naira, action, history }: Props) {
  const tooLow = balance !== null && balance < minWei;
  const progress = balance !== null && minWei > 0n ? Math.min(1, Number((balance * 1000n) / minWei) / 1000) : 0;

  return (
    <AppShell>
      <PageHeader title="Cash out" action={<RewardsTabs />} />

      <div className="mt-8 grid gap-10">
        <section aria-label="Your balance" className="grain relative overflow-hidden rounded-card bg-ink px-6 py-7 text-white shadow-[0_6px_0_#050913] sm:px-9 sm:py-9 [&_:focus-visible]:outline-white">
          <Coin3D size={44} className="pointer-events-none absolute right-4 top-4 sm:right-8 sm:top-7 sm:h-14 sm:w-14" />
          <div className="flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium text-white/70">Your balance</p>
              {loading ? (
                <Sk className="mt-3 h-14 w-56 rounded-lg bg-white/10" />
              ) : balance !== null ? (
                <p className="mt-3 flex items-baseline gap-2 whitespace-nowrap font-mono font-semibold leading-none tracking-[-0.04em] tabular-nums text-[length:var(--hero-m)] sm:text-[length:var(--hero-d)]" style={heroSize(compactG(balance))} title={`${fmtGD(balance)} G$`} aria-label={`${fmtGD(balance)} G$`}>
                  {compactG(balance)}<span className="text-xl font-medium tracking-normal text-white/60 sm:text-2xl">G$</span>
                </p>
              ) : (
                <p className="mt-3 text-base text-white/70">Balance unavailable.</p>
              )}
              {!tooLow && naira !== null && <p className="mt-4 font-mono text-lg tabular-nums text-white/80">≈ ₦{naira.toLocaleString()}</p>}
            </div>
          </div>

          {tooLow && (
            <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
              <div className="min-w-0 flex-1">
                <div role="progressbar" aria-label="Progress to the cash out minimum" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="h-2 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-coral-300" style={{ width: `${progress * 100}%` }} />
                </div>
                <p className="mt-2 text-sm text-white/70"><span className="font-mono tabular-nums text-white">{fmtGD(balance!, 0)}</span> of <span className="font-mono tabular-nums">{fmtGD(minWei, 0)}</span> G$ to cash out</p>
              </div>
              <ButtonLink href="/earn" variant="inverse" className="w-full sm:w-auto">Earn more</ButtonLink>
            </div>
          )}
        </section>

        {/* The GoodCash button opens its own dialog in place (not in a portal), so it must not sit inside the panel above:
            that panel has its own stacking layer and clips, and the dialog would end up under the app's top and bottom bars.
            Out here it sits on the light page, where the coral button also has its full contrast. */}
        {!tooLow && balance !== null && <div className="-mt-4 [&>button]:w-full sm:[&>button]:w-auto sm:[&>button]:min-w-[16rem]">{action}</div>}

        {history.length > 0 && (
          <section aria-label="Recent cash outs">
            <h2 className="font-display text-2xl text-ink">Recent</h2>
            <ul className="-mx-3 mt-4 grid gap-1">
              {history.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-4 rounded-input px-3 py-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-mono text-base font-semibold tabular-nums text-ink"><GMark size={18} />{fmtGD(c.amountG)}<span className="font-sans text-muted" aria-hidden>→</span><span className="sr-only"> paid out as </span>₦{c.receive.naira.toLocaleString()}</p>
                    <p className="mt-0.5 text-sm text-muted">{new Date(c.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
                  </div>
                  <Badge tone={STATUS_TONE[c.status as keyof typeof STATUS_TONE] ?? "outline"}>{STATUS_LABEL[c.status] ?? c.status}</Badge>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="px-1 text-sm text-muted">Bank details go to GoodCash, not LearnIt.</p>
      </div>
    </AppShell>
  );
}
