"use client";
import type { ReactNode } from "react";
import { Book3D, Coin3D, Star3D, Trophy3D } from "@/components/art/Objects";
import { useState } from "react";
import { BookOpen, CheckCircle2, ChevronDown, Clock, Gift, Trophy, XCircle } from "@/components/icons";
import { fmtGD } from "@learnit/backend/format";
import { compactG } from "./compactG";
import { heroSize } from "./heroSize";
import { AppShell } from "@/components/AppShell";
import { RewardsTabs } from "@/components/RewardsTabs";
import { Badge, Button, ButtonLink, GMark, Notice, PageHeader, Progress } from "@/components/ui";
import { cn } from "@/lib/cn";

export type V = { id: string; root: `0x${string}`; amount: string; nonce: string; expiry: number; signature: `0x${string}`; reason: string };
export type Data = { verified: boolean; vouchers: V[]; earnedToday: string; dailyCap: string; capRemaining: string };
export type Step = null | "checking" | "wallet" | "confirming";
export type VoucherState = "ready" | "expired" | "claimed";

export const STEP_LABEL: Record<Exclude<Step, null>, string> = { checking: "Checking…", wallet: "Confirm in your wallet", confirming: "Waiting for confirmation" };

/** A small 3D object for each kind of reward, so the list reads at a glance. */
const ART: Record<string, ReactNode> = { lesson: <Book3D size={44} />, checkpoint: <Trophy3D size={44} />, league: <Star3D size={44} />, welcome: <Coin3D size={44} /> };

const REASON: Record<string, { label: string; Icon: typeof BookOpen }> = {
  lesson: { label: "Lesson passed", Icon: BookOpen },
  checkpoint: { label: "Checkpoint passed", Icon: CheckCircle2 },
  league: { label: "Leaderboard bonus", Icon: Trophy },
  welcome: { label: "Welcome G$", Icon: Gift },
};

function expiresIn(expiry: number, now: number) {
  const s = expiry - now;
  if (s <= 0) return "Expired";
  const h = Math.floor(s / 3600), d = Math.floor(h / 24);
  return d >= 1 ? `Expires in ${d} day${d === 1 ? "" : "s"}` : h >= 1 ? `Expires in ${h} ${h === 1 ? "hour" : "hours"}` : "Expires soon";
}

type Props = {
  data: Data;
  stateOf: (v: V) => VoucherState;
  now: number;
  live: boolean;
  isPaused: boolean;
  step: Step;
  done: string | null;
  err: string | null;
  resetAt: string;
  onClaim: (batch: V[]) => void;
  /** The daily GoodDollar claim, shown first: G$ lives here, not on Home. */
  daily?: ReactNode;
};

/**
 * The Rewards page, drawn from props only, so the claim logic stays in the page and this can be previewed with sample data.
 * Layout: one dominant number and one coral action (claim), the daily limit as a quiet line, then the rewards grouped by space, not rules.
 */
/**
 * The Rewards page, drawn from props only, so the claim logic stays in the page and this can be previewed with sample data.
 * It shows only what the person can act on: the amount to claim and one button, what expires first, the rewards, and the daily limit
 * only once it matters. Nothing is explained that the screen already says.
 */
export function RewardsView({ data, stateOf, now, live, isPaused, step, done, err, resetAt, onClaim, daily }: Props) {
  const [showHistory, setShowHistory] = useState(false);
  const busy = step !== null;
  const list = data.vouchers;
  const ready = list.filter((v) => stateOf(v) === "ready").sort((a, b) => a.expiry - b.expiry);
  const history = list.filter((v) => stateOf(v) !== "ready");
  const total = ready.reduce((s, v) => s + BigInt(v.amount), 0n);
  const cap = BigInt(data.dailyCap);
  const earned = BigInt(data.earnedToday);
  const capReached = data.verified && earned > 0n && BigInt(data.capRemaining) <= 0n;
  const soonest = ready[0];
  const urgent = soonest && soonest.expiry - now < 2 * 86_400 ? expiresIn(soonest.expiry, now) : null;
  const canClaim = ready.length > 0 && !isPaused;

  const row = (v: V) => {
    const st = stateOf(v);
    const reason = REASON[v.reason] ?? { label: "Reward", Icon: Gift };
    const soon = st === "ready" && v.expiry - now < 86_400;
    const StateIcon = st === "claimed" ? CheckCircle2 : st === "expired" ? XCircle : Clock;
    return (
      <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-input px-3 py-3 sm:flex-nowrap">
        <span className={cn("shrink-0", st !== "ready" && "opacity-50 grayscale")}>{ART[v.reason] ?? <Coin3D size={44} />}</span>
        <div className="min-w-0 flex-1">
          <p className={cn("text-base font-semibold", st === "ready" ? "text-ink" : "text-ink-2")}>{reason.label}</p>
          <p className={cn("mt-0.5 flex items-center gap-1.5 text-sm", soon ? "font-medium text-coral-700" : "text-muted")}>
            <StateIcon size={14} aria-hidden className={st === "claimed" ? "text-sage-700" : undefined} />
            {st === "claimed" ? "Paid" : st === "expired" ? "Expired" : expiresIn(v.expiry, now)}
          </p>
        </div>
        <p className={cn("flex min-w-[6rem] items-center justify-end gap-2 font-mono text-base font-semibold tabular-nums", st === "ready" ? "text-ink" : "text-muted")}><GMark size={20} /><span className="min-w-[3.5ch] text-right">{fmtGD(v.amount)}</span></p>
        {/* With one reward waiting the big button already claims it, so the row does not repeat it. */}
        {st === "ready" && ready.length > 1 && canClaim && (
          <div className="flex w-full justify-end sm:w-[92px]"><Button size="md" variant="outline" disabled={busy || !live} onClick={() => onClaim([v])} aria-label={`Claim ${reason.label.toLowerCase()}, ${fmtGD(v.amount)} G$`}>Claim</Button></div>
        )}
        {st === "ready" && ready.length <= 1 && <span className="hidden w-[92px] sm:block" aria-hidden />}
        {st === "claimed" && <div className="flex w-full justify-end sm:w-[92px]"><Badge tone="sage" icon={CheckCircle2}>Claimed</Badge></div>}
        {st === "expired" && <div className="flex w-full justify-end sm:w-[92px]"><Badge tone="neutral">Expired</Badge></div>}
      </li>
    );
  };

  const notices = (
    <div className="grid gap-3 empty:hidden">
      {!data.verified && <Notice tone="warning" title="Verify to earn" action={<ButtonLink href="/home" variant="outline" size="md">Verify with GoodDollar</ButtonLink>}>Rewards need a quick GoodDollar face check.</Notice>}
      {!live && <Notice tone="info">Rewards are not live yet.</Notice>}
      {isPaused && <Notice tone="paused" title="Claiming is paused">Your rewards stay valid for 7 days.</Notice>}
      {capReached && <Notice tone="info">Daily limit reached. It resets at {resetAt}.</Notice>}
    </div>
  );

  return (
    <AppShell>
      <PageHeader title="Rewards" action={<RewardsTabs />} />

      <div className="mt-8 grid gap-6">
        {daily}
        {daily && <h2 className="-mb-2 mt-2 text-[13px] font-semibold text-muted">From lessons</h2>}
        {/* Something to claim: one number, one button. Nothing to claim: no big empty panel, just the next step. */}
        {ready.length > 0 ? (
          <section aria-label="Ready to claim" className="grain relative overflow-hidden rounded-card bg-ink px-6 py-7 text-white shadow-[0_6px_0_#050913] sm:px-9 sm:py-9 [&_:focus-visible]:outline-white">
            <div className="flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-white/70">Ready to claim</p>
                <p className="mt-3 flex items-baseline gap-2 whitespace-nowrap font-mono font-semibold leading-none tracking-[-0.04em] tabular-nums text-[length:var(--hero-m)] sm:text-[length:var(--hero-d)]" style={heroSize(compactG(total))} title={`${fmtGD(total)} G$`} aria-label={`${fmtGD(total)} G$`}>
                  {compactG(total)}<span className="text-xl font-medium tracking-normal text-white/60 sm:text-2xl">G$</span>
                </p>
                {urgent && <p className="mt-4 text-base font-medium text-coral-300">{soonest && ready.length > 1 ? "First one" : "It"} {urgent.charAt(0).toLowerCase() + urgent.slice(1)}</p>}
              </div>
              {canClaim && (
                <Button size="lg" className="w-full sm:w-auto" onClick={() => onClaim(ready)} loading={busy} disabled={!live}>
                  {busy ? STEP_LABEL[step!] : ready.length === 1 ? "Claim" : "Claim all"}
                </Button>
              )}
            </div>
          </section>
        ) : (
          <section aria-label="Ready to claim" className="flex flex-col items-start gap-4 rounded-card bg-sunken px-6 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-9">
            <p className="font-display text-2xl text-ink">Nothing to claim</p>
            <ButtonLink href="/learn" variant="primary">Take a lesson</ButtonLink>
          </section>
        )}

        {notices}

        {/* The limit only matters as it fills, so it is one slim line and the bar. */}
        {!capReached && earned > 0n && (
          <section aria-label="Today's limit" className="px-1">
            <p className="flex items-baseline justify-between text-sm text-muted">
              <span>Today</span>
              <span><span className="font-mono font-semibold tabular-nums text-ink">{fmtGD(data.earnedToday)}</span> / <span className="font-mono tabular-nums">{fmtGD(data.dailyCap)}</span> G$</span>
            </p>
            <Progress className="mt-2 h-1.5" value={cap > 0n ? Number((earned * 1000n) / cap) / 1000 : 0} label="Share of today's limit earned" />
          </section>
        )}

        {ready.length > 0 && <ul aria-label="Rewards to claim" className="-mx-3 grid gap-1">{ready.map(row)}</ul>}

        {history.length > 0 && (
          <div>
            <button type="button" onClick={() => setShowHistory((v) => !v)} aria-expanded={showHistory}
              className="-mx-3 inline-flex h-11 cursor-pointer items-center gap-2 rounded-input px-3 text-sm font-medium text-ink-2 transition hover:bg-sunken hover:text-ink">
              History ({history.length})
              <ChevronDown size={16} aria-hidden className={cn("transition-transform duration-200", showHistory && "rotate-180")} />
            </button>
            {showHistory && <ul className="-mx-3 mt-2 grid gap-1">{history.map(row)}</ul>}
          </div>
        )}

        <div className="grid gap-3 empty:hidden" aria-live="polite">
          {busy && ready.length <= 1 && <Notice tone="info">{STEP_LABEL[step!]}</Notice>}
          {done && <Notice tone="success">{done}</Notice>}
          {err && <Notice tone="danger">{err}</Notice>}
        </div>
      </div>
    </AppShell>
  );
}
