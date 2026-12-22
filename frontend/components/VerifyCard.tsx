"use client";
import { useState } from "react";
import { useSignMessage, useWallets } from "@privy-io/react-auth";
import { isHex } from "viem";
import { usePublicClient, useWalletClient } from "wagmi";
import { ScanFace } from "@/components/icons";
import { useMe } from "@/lib/useMe";
import { CHAIN_ID, GOODDOLLAR_SDK_ENV } from "@learnit/backend/chain";
import { Button, Card } from "./ui";

export function VerifyCard() {
  const { data: me } = useMe();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const { ready: walletsReady, wallets } = useWallets();
  const { signMessage } = useSignMessage();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function go() {
    if (!me || !publicClient || !walletClient) return;
    const account = walletClient.account.address;
    if (account.toLowerCase() !== me.wallet.toLowerCase()) {
      setErr("Switch to the wallet you use to sign in to LearnIt, then try again.");
      return;
    }
    const embedded = wallets.some((wallet) =>
      wallet.walletClientType === "privy" && wallet.address.toLowerCase() === account.toLowerCase(),
    );
    setBusy(true); setErr(null);
    try {
      const { IdentitySDK } = await import("@goodsdks/citizen-sdk");
      const signer = embedded ? walletClient.extend(() => ({
        async signMessage({ message }: Parameters<typeof walletClient.signMessage>[0]) {
          if (typeof message !== "string") throw new Error("Expected a verification message.");
          const { signature } = await signMessage({ message }, { address: account });
          if (!isHex(signature)) throw new Error("The wallet did not return a valid signature.");
          return signature;
        },
      })) : walletClient;
      // Pin the signer to the LearnIt wallet instead of using the first address returned by the provider.
      const identity = new IdentitySDK({ account, publicClient, walletClient: signer, env: GOODDOLLAR_SDK_ENV } as never);
      const link = await identity.generateFVLink(false, `${window.location.origin}/?fv=1`, CHAIN_ID as never);
      window.location.href = link;
    } catch {
      setErr("We could not open GoodDollar verification. Try again and approve the message in your wallet.");
      setBusy(false);
    }
  }
  return (
    <Card className="overflow-hidden">
      <div className="bg-sage-50 px-6 pb-5 pt-6">
        <span className="grid h-11 w-11 place-items-center rounded-input bg-surface text-sage-700 shadow-card ring-1 ring-sage-100"><ScanFace size={22} strokeWidth={1.75} aria-hidden /></span>
        <h2 className="mt-4 text-lg font-semibold tracking-[-0.015em] text-ink">Verify to claim and earn</h2>
        <p className="mt-1 text-pretty text-sm leading-relaxed text-ink-2">A quick GoodDollar face check proves you are one person. You need it to claim daily G$, earn lesson rewards and stake.</p>
      </div>
      <div className="p-6 pt-5">
        <Button onClick={go} loading={busy} disabled={!me || !publicClient || !walletClient || !walletsReady} block>{busy ? "Opening GoodDollar…" : "Verify with GoodDollar"}</Button>
        <p className="mt-3 text-center text-xs text-muted">Lessons stay free either way.</p>
        {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
      </div>
    </Card>
  );
}
