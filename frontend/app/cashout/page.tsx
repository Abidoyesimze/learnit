"use client";
import { useAccount, useWalletClient } from "wagmi";
import { useQuery } from "@tanstack/react-query";
import { parseUnits, formatUnits } from "viem";
import { GoodCashProvider, CashOutButton, useBalance, useQuote, type CashOutEvent } from "@goodcash/react";
import { AppShell } from "@/components/AppShell";
import { Notice } from "@/components/ui";
import { CashoutView, type CashOutRow } from "@/components/rewards/CashoutView";
import { useAuthGate } from "@/components/useAuthGate";
import { useMe } from "@/lib/useMe";
import { useApi } from "@/lib/useApi";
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

  // What the whole balance pays out right now, for the "about" line. Only asked for once the person is over the minimum.
  const { quote: balanceQuote } = useQuote(!tooLow && balance !== null ? formatUnits(balance, 18) : null);

  return (
    <CashoutView
      balance={balance}
      loading={loading}
      minWei={minWei}
      naira={balanceQuote?.receive.naira ?? null}
      history={history?.cashOuts ?? []}
      action={address && walletClient ? (
        <CashOutButton signer={walletClient} wallet={address} defaultAmountG={balance !== null ? formatUnits(balance, 18) : undefined} partnerRef={me?.id} label="Cash out to naira" onEvent={onEvent} />
      ) : null}
    />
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
