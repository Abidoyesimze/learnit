"use client";
import { useEffect, useState } from "react";
import { Check, Copy, Send } from "@/components/icons";
import { Coin3D } from "@/components/art/Objects";
import { buttonClass } from "@/components/ui";
import { Sheet } from "@/components/ui/Sheet";
import { short } from "@learnit/backend/format";
import { CELO_HELP_URL } from "@/lib/links";
import { LOW_GAS_EVENT } from "@/lib/lowGas";
import { useMe } from "@/lib/useMe";

/**
 * Opens by itself when a payment fails for lack of CELO (the network fee). Sends people to the Telegram group for more,
 * and lets them copy their wallet address to share there. Closed with the X.
 */
export function LowGasPopup() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { data: me } = useMe();
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(LOW_GAS_EVENT, on);
    return () => window.removeEventListener(LOW_GAS_EVENT, on);
  }, []);
  async function copy() {
    if (!me?.wallet) return;
    try { await navigator.clipboard.writeText(me.wallet); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the address is on screen */ }
  }
  return (
    <Sheet open={open} onClose={() => setOpen(false)} title={<span className="flex items-center gap-2.5"><Coin3D size={32} />You are low on CELO</span>} modal>
      <p className="text-[15px] leading-relaxed text-ink-2">Get more in our Telegram group. Share your address there.</p>
      {me?.wallet && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-sunken px-3.5 py-3">
          <div className="min-w-0">
            <p className="text-[13px] text-muted">Your wallet address</p>
            <p className="mt-0.5 font-mono text-[15px] font-semibold text-ink">{short(me.wallet)}</p>
          </div>
          <button type="button" onClick={() => void copy()} aria-label={copied ? "Wallet address copied" : "Copy wallet address"}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-surface px-3.5 text-sm font-bold text-ink shadow-[inset_0_0_0_1.5px_var(--line-strong),0_3px_0_var(--raise)] transition active:translate-y-[2px] active:shadow-[inset_0_0_0_1.5px_var(--line-strong),0_1px_0_var(--raise)] motion-reduce:active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink">
            {copied ? <><Check size={16} aria-hidden className="text-sage-700" /><span className="text-sage-700">Copied</span></> : <><Copy size={16} aria-hidden />Copy</>}
          </button>
        </div>
      )}
      <a href={CELO_HELP_URL} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "primary", size: "lg", className: "mt-5 w-full" })}>
        <Send size={18} aria-hidden />Open Telegram
      </a>
    </Sheet>
  );
}
