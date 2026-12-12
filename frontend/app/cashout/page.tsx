"use client";
import { useAccount, useWalletClient } from "wagmi";
import { useQuery } from "@tanstack/react-query";
import { parseUnits, formatUnits } from "viem";
import { GoodCashProvider, CashOutButton, useBalance, useQuote, type CashOutEvent } from "@goodcash/react";
import { AppShell } from "@/components/AppShell";
import { RewardsTabs } from "@/components/RewardsTabs";
import { Badge, ButtonLink, Card, GMark, Notice, PageHeader } from "@/components/ui";
import { Sk } from "@/components/ui/Sk";
import { useAuthGate } from "@/components/useAuthGate";
import { useMe } from "@/lib/useMe";
import { useApi } from "@/lib/useApi";
import { fmtGD } from "@learnit/backend/format";
import { MIN_CASHOUT_G } from "@learnit/backend/goodcash";
import { EarnSkeleton } from "@/components/Skeletons";

// Matches the app's own tokens (frontend/app/globals.css): warm canvas, navy ink, coral as the one action
// color, sage for success - so the widget reads as part of LearnIt, not a bolted-on third-party popup.
const THEME = {
  background: "#f8f6f1", surface: "#ffffff", ink: "#0f172a",
  accent: "#b9563e", accentInk: "#ffffff", highlight: "#dce6de", success: "#5a7a65",
  radius: 16, font: '"Inter Variable", Inter, system-ui, sans-serif',
  mode: "light" as const,
};

type CashOutRow = { id: string; status: string; amountG: string; receive: { naira: number }; createdAt: string };
const STATUS_LABEL: Record<string, string> = { paid: "Paid", sent: "Sent", pending: "Pending", failed: "Failed", refunded: "Refunded", expired: "Expired" };
const STATUS_TONE = { paid: "sage", failed: "coral", refunded: "coral", expired: "outline" } as const;

function CashoutInner() {
  const { address } = useAccount();
  const { data: walletClient } = useWalletClient();
  const { data: me } = useMe();
  const api = useApi();
  const { balance, loading } = useBalance(address);
  const { data: history, refetch } = useQuery({
    queryKey: ["goodcash-history"],
    queryFn: () => api<{ cashOuts: CashOutRow[] }>("/api/goodcash/history"),
    enabled: !!me,
    staleTime: 30_000,
  });
  // GoodCash's own floor moves with the exchange rate (it was 5,060 G$ the day this was built, above
  // LearnIt's own 5,000 floor) - any quote reports the current one, so probe with our own floor just to
  // read it back, and gate on whichever of the two is higher right now.
  const { quote } = useQuote(MIN_CASHOUT_G);
  const effectiveMinG = Math.max(Number(MIN_CASHOUT_G), quote?.minimumG ?? 0);
  const minWei = parseUnits(String(effectiveMinG), 18);
  const tooLow = balance !== null && balance < minWei;
  const onEvent = (e: CashOutEvent) => { if (e.type === "cashout.paid" || e.type === "cashout.sent") void refetch(); };

  return (
    <AppShell>
      <PageHeader eyebrow="Rewards and staking" title="Cash out" description="Turn the G$ you've earned into naira in your bank account." action={<RewardsTabs />} />

      <Card className="mt-8 p-5">
        <p className="text-sm font-medium text-muted">Your G$ balance</p>
        {loading ? (
          <Sk className="mt-3 h-9 w-36 rounded-lg" />
        ) : balance !== null ? (
          <p className="font-mono tabular mt-3 flex items-center gap-2 text-[2rem] font-semibold leading-none tracking-[-0.03em] text-ink"><GMark size={26} />{fmtGD(balance)}</p>
        ) : (
          <p className="mt-3 text-sm text-muted">Balance unavailable.</p>
        )}

        {tooLow ? (
          <Notice tone="info" className="mt-4" action={<ButtonLink href="/earn" variant="outline" size="sm">Go earn more</ButtonLink>}>
            You need at least {fmtGD(minWei, 0)} G$ to cash out.
          </Notice>
        ) : (
          address && walletClient && (
            <div className="mt-5">
              <CashOutButton
                signer={walletClient}
                wallet={address}
                defaultAmountG={balance !== null ? formatUnits(balance, 18) : undefined}
                partnerRef={me?.id}
                label="Cash out to naira"
                onEvent={onEvent}
              />
            </div>
          )
        )}
        <p className="mt-4 text-xs text-muted">Minimum {fmtGD(minWei, 0)} G$ per cash out. You enter your bank details on GoodCash&apos;s own secure screen. LearnIt never sees them.</p>
      </Card>

      {!!history?.cashOuts.length && (
        <Card className="mt-6 overflow-hidden">
          <div className="border-b border-line px-5 py-3"><h2 className="text-sm font-semibold text-ink">Recent cash outs</h2></div>
          <ul className="divide-y divide-line">
            {history.cashOuts.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-4 px-5 py-3">
                <div>
                  <p className="text-sm font-medium text-ink">{fmtGD(c.amountG)} G$ &rarr; &#8358;{c.receive.naira.toLocaleString()}</p>
                  <p className="text-xs text-muted">{new Date(c.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
                </div>
                <Badge tone={STATUS_TONE[c.status as keyof typeof STATUS_TONE] ?? "outline"}>{STATUS_LABEL[c.status] ?? c.status}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </AppShell>
  );
}

export default function CashoutPage() {
  const ok = useAuthGate();
  const key = process.env.NEXT_PUBLIC_GOODCASH_KEY;
  if (!ok) return <EarnSkeleton />;
  if (!key) return <AppShell><Notice tone="warning" title="Not configured">Cash out isn&apos;t set up yet.</Notice></AppShell>;
  return (
    <GoodCashProvider publishableKey={key} theme={THEME}>
      <CashoutInner />
    </GoodCashProvider>
  );
}
