"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, useApi } from "@/lib/useApi";
import { useGoodSdk } from "@/lib/useGoodSdk";
import { friendlyError } from "@/lib/txErrors";
import { nextClaimText } from "@/lib/countdown";
import { fmtGD } from "@learnit/backend/format";
import { Coin3D } from "./art/Objects";
import { Button } from "./ui";
import { Sk } from "./Skeletons";

type Status = { claimable: string; canClaim: boolean; nextClaimAt: number | null; dayEndsAt: number };

/** A claim that reached the chain but could not be recorded yet is kept here and recorded on the next visit, so it is never lost or claimed twice. */
const PENDING_KEY = "learnit.claim-pending";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const readPending = () => { try { return localStorage.getItem(PENDING_KEY); } catch { return null; } };
const writePending = (h: string | null) => { try { if (h) localStorage.setItem(PENDING_KEY, h); else localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ } };

/** Seconds until `to` (a unix time), counting down live. Null when there is no time. It starts from the real value, so it never flashes 0. */
function useSecondsUntil(to: number | null) {
  const calc = () => (to ? Math.max(0, to - Math.floor(Date.now() / 1000)) : null);
  const [left, setLeft] = useState<number | null>(calc);
  useEffect(() => {
    setLeft(calc());
    if (!to) return;
    const id = setInterval(() => setLeft(calc()), 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to]);
  return left;
}

/**
 * The daily GoodDollar claim: its state and the claim itself, shared by the slim strip on Home and the full section on Rewards.
 * A claim that reaches the chain is recorded on the server (and retried on the next visit if that fails), so it is never lost or offered twice.
 */
function useDailyClaim() {
  const api = useApi();
  const sdk = useGoodSdk();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["ubi"], queryFn: () => api<Status>("/api/ubi/status"), refetchInterval: 60_000 });
  const left = useSecondsUntil(data?.nextClaimAt ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  /** Tells the server about a claim that is on the chain. It can take a moment to be seen there, so it tries a few times, quietly. */
  async function record(hash: string) {
    for (let i = 0; i < 5; i++) {
      try { await api("/api/ubi/claimed", { method: "POST", body: JSON.stringify({ txHash: hash }) }); return true; }
      catch (e) { if (e instanceof ApiError && e.status !== 503 && e.status < 500) throw e; await sleep(2000); }
    }
    return false;
  }

  // A claim from an earlier visit that was not recorded yet: record it now.
  useEffect(() => {
    const pending = readPending();
    if (!pending) return;
    void record(pending).then((ok) => { if (ok) { writePending(null); void qc.invalidateQueries({ queryKey: ["ubi"] }); } }).catch(() => writePending(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When the wait runs out, ask the server again so it flips to "Claim" without a reload.
  useEffect(() => { if (data && !data.canClaim && left === 0) void qc.invalidateQueries({ queryKey: ["ubi"] }); }, [left, data, qc]);

  async function claim(): Promise<boolean> {
    if (!sdk || !data) return false;
    setBusy(true); setErr(null);
    try {
      const receipt = await sdk.claim.claim();
      const hash = (receipt as { transactionHash: string }).transactionHash;
      // The claim is on the chain. Show it as claimed at once, so it is never offered again while the record catches up.
      qc.setQueryData<Status>(["ubi"], (s) => (s ? { ...s, claimable: "0", canClaim: false, nextClaimAt: s.dayEndsAt } : s));
      writePending(hash);
      if (await record(hash)) writePending(null);
      void qc.invalidateQueries({ queryKey: ["ubi"] });
      return true;
    } catch (e) {
      setErr(friendlyError(e));
      void qc.invalidateQueries({ queryKey: ["ubi"] });
      return false;
    } finally { setBusy(false); }
  }
  return { data, isLoading, left, busy, err, claim, ready: !!sdk };
}

const errorLine = (err: string | null) => err && <p role="alert" className="mt-3 rounded-input bg-coral-50 px-3 py-2 text-sm text-coral-700">{err}</p>;

/** Home: a slim raised strip, shown only while today's G$ is waiting. Claimed, it goes away until tomorrow; the full claim lives on Rewards. */
export function ClaimStrip() {
  const router = useRouter();
  const c = useDailyClaim();
  if (!c.data?.canClaim) return null;
  return (
    <div>
      <section aria-label="Daily GoodDollar" className="flex items-center gap-3 rounded-[18px] bg-surface py-3 pl-2.5 pr-3 shadow-[inset_0_0_0_1.5px_var(--line),0_4px_0_var(--line)]">
        <Coin3D size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold text-ink"><span className="tabular font-mono">{fmtGD(c.data.claimable)} G$</span> to claim today</p>
          <p className="text-[13px] text-muted">Your daily GoodDollar, free once a day</p>
        </div>
        <Button size="sm" loading={c.busy} disabled={!c.ready} onClick={async () => { if (await c.claim()) router.push("/learn"); }}>Claim</Button>
      </section>
      {errorLine(c.err)}
    </div>
  );
}

/** Rewards: the daily claim in full, with the amount, the button, and when the next one comes once it is claimed. */
export function DailyClaim() {
  const c = useDailyClaim();
  if (c.isLoading || !c.data) return <Sk className="h-[140px] w-full rounded-card" />;
  const d = c.data;
  return (
    <section aria-labelledby="daily-gd">
      <h2 id="daily-gd" className="mb-3 text-[13px] font-semibold text-muted">Daily GoodDollar</h2>
      <div className="flex items-center gap-3.5">
        <Coin3D size={52} />
        <div className="min-w-0 flex-1">
          <p className="tabular font-mono text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink">{d.canClaim ? `${fmtGD(d.claimable)} G$` : "Claimed today"}</p>
          <p className="text-[13px] text-muted">{d.canClaim ? "Free once a day for verified people." : <span aria-live="off">The next one is ready {c.left !== null && c.left > 0 ? nextClaimText(c.left).replace(/^next /, "") : "soon"}.</span>}</p>
        </div>
      </div>
      {d.canClaim && <Button size="lg" block className="mt-4" loading={c.busy} disabled={!c.ready} onClick={() => void c.claim()}>{c.busy ? "Claiming…" : "Claim today's G$"}</Button>}
      {errorLine(c.err)}
    </section>
  );
}
