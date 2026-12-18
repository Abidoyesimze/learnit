"use client";
import { useState } from "react";
import { Check, Copy } from "@/components/icons";
import { Coin3D } from "@/components/art/Objects";
import { Button } from "@/components/ui";
import { Sheet } from "@/components/ui/Sheet";
import { short } from "@learnit/backend/format";

/**
 * Our own confirmation for a reward claim, shown before the claim is sent from a LearnIt (built-in) wallet.
 * The wallet's own approval window shows the rewards pool contract as "To", which reads as if the G$ goes there.
 * A claim only pays INTO the person's wallet, so this sheet shows their address (with Copy) and what it costs.
 */
export function ClaimSheet({ open, onClose, onConfirm, amount, address }: { open: boolean; onClose: () => void; onConfirm: () => void; amount: string; address: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(address); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the address is on screen */ }
  }
  return (
    <Sheet open={open} onClose={onClose} title={`Claim ${amount} G$`}>
      <div className="flex items-center gap-3.5">
        <Coin3D size={52} />
        <p className="text-sm text-muted">Paid from the LearnIt rewards pool</p>
      </div>
      <dl className="mt-5 rounded-2xl bg-sunken px-4">
        <div className="flex min-h-14 items-center justify-between gap-3">
          <div><dt className="text-[13px] text-muted">Paid into your wallet</dt><dd className="mt-0.5 font-mono text-base font-semibold text-ink">{short(address)}</dd></div>
          <button type="button" onClick={() => void copy()} aria-label={copied ? "Wallet address copied" : `Copy wallet address ${address}`}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-surface px-3 text-[13px] font-bold text-ink shadow-[inset_0_0_0_1.5px_var(--line-strong),0_3px_0_var(--raise)] transition active:translate-y-[2px] active:shadow-[inset_0_0_0_1.5px_var(--line-strong),0_1px_0_var(--raise)] motion-reduce:active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink">
            {copied ? <><Check size={15} aria-hidden className="text-sage-700" /><span className="text-sage-700">Copied</span></> : <><Copy size={15} aria-hidden />Copy</>}
          </button>
        </div>
        <div className="flex min-h-11 items-center justify-between border-t border-line text-[15px]"><dt className="text-muted">Network</dt><dd className="font-semibold text-ink">Celo</dd></div>
        <div className="flex min-h-11 items-center justify-between border-t border-line text-[15px]"><dt className="text-muted">Fee</dt><dd className="font-semibold text-ink">{"<$0.01"}</dd></div>
      </dl>
      <Button size="lg" className="mt-5 w-full" onClick={onConfirm}>Claim {amount} G$</Button>
    </Sheet>
  );
}
