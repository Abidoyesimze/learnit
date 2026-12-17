"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccount, usePublicClient, useSignMessage, useWriteContract } from "wagmi";
import { celo } from "wagmi/chains";
import { friendlyError } from "@/lib/txErrors";
import { ApiError, useApi } from "@/lib/useApi";
import { ADDR, identityAbi } from "@learnit/backend/chain";
import { flowClaimMessage } from "@learnit/backend/flowClaim";
import { planBallot, type Ballot } from "@learnit/backend/voteBallot";
import { Award, Check } from "@/components/icons";
import { Button, Card, Notice } from "./ui";

// GoodDollar's "GoodBuilders" Flow Council: Celo wallets with voting power there choose how a funding
// pool gets split among projects. One tap puts every vote a wallet has not placed yet behind LearnIt. Each epoch the council adds 10 votes
// to voters who used over 80% of theirs, so the button comes back on its own when a new epoch gives a wallet spare votes, and
// disables itself once they are placed (checked against the chain, so it stays disabled across reloads too). See backend/src/voteBallot.ts.
const COUNCIL = "0x889e0aADaA3F8B28A794ef70dA147827C620a590";
const LEARNIT = "0x6dd5bf59F6bc4b2776c6891bF5C54198BFFA14C3";

const abi = [
  { type: "function", name: "vote", stateMutability: "nonpayable", outputs: [],
    inputs: [{ name: "_votes", type: "tuple[]", components: [
      { name: "recipient", type: "address" }, { name: "amount", type: "uint96" }] }] },
  { type: "function", name: "getVotes", stateMutability: "view",
    inputs: [{ name: "_account", type: "address" }],
    outputs: [{ name: "", type: "tuple[]", components: [
      { name: "recipient", type: "address" }, { name: "amount", type: "uint96" }] }] },
  { type: "function", name: "getVoter", stateMutability: "view",
    inputs: [{ name: "_account", type: "address" }],
    outputs: [{ name: "voter", type: "tuple", components: [
      { name: "account", type: "address" }, { name: "votingPower", type: "uint96" },
      { name: "votes", type: "tuple[]", components: [
        { name: "recipientId", type: "uint160" }, { name: "amount", type: "uint96" }] }] }] },
] as const;

const ZERO = "0x0000000000000000000000000000000000000000";

/** The next vote() call this wallet should make, computed ahead of the tap so onVote() has nothing
 *  left to read: just one read (not two sequential ones) before the wallet is asked to sign, which
 *  matters on mobile WalletConnect, where extra delay between tapping and sending the request widens
 *  the window for the relay/session to drop it (wallet opens but never receives anything). */
function useNextBallot() {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: celo.id });
  return useQuery({
    queryKey: ["flow-council-ballot", address],
    enabled: !!address && !!client,
    queryFn: async (): Promise<Ballot> => {
      const [voter, current] = await Promise.all([
        client!.readContract({ address: COUNCIL, abi, functionName: "getVoter", args: [address!] }),
        client!.readContract({ address: COUNCIL, abi, functionName: "getVotes", args: [address!] }),
      ]);
      // Voting rights come from GoodDollar verification: a verified wallet can claim them with one free signature.
      const verified = voter.votingPower === 0n
        ? (await client!.readContract({ address: ADDR.identity, abi: identityAbi, functionName: "getWhitelistedRoot", args: [address!] })) !== ZERO
        : true;
      return planBallot({ votingPower: voter.votingPower, current: [...current], learnit: LEARNIT, verified });
    },
  });
}

/** Everything a vote button needs: whether this wallet has voted, the label for the button, and the tap itself.
 *  Shared by the profile card and the Tips card on Home, so both agree and a person who has voted sees neither ask again. */
export function useVote() {
  const { writeContractAsync, isPending } = useWriteContract();
  const { signMessageAsync } = useSignMessage();
  const { address } = useAccount();
  const api = useApi();
  const [claiming, setClaiming] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const { data: ballot, isLoading: checking, refetch } = useNextBallot();
  const voted = result?.ok || ballot?.kind === "already-voted";

  /** Claims voting rights: the wallet signs a free message, Flow State checks GoodDollar verification and adds the wallet as a voter.
   *  Then waits (a few seconds at most) for the chain to show the new voting power, and returns the ballot ready to send. */
  async function claimRights(): Promise<Ballot | null> {
    const issuedAt = Date.now();
    const signature = await signMessageAsync({ message: flowClaimMessage(address!, issuedAt) });
    await api("/api/flow-claim", { method: "POST", body: JSON.stringify({ address, issuedAt, signature }) });
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 2500));
      const next = (await refetch()).data;
      if (next && next.kind !== "needs-claim") return next;
    }
    return null;
  }

  async function onVote() {
    if (!ballot) return;
    setResult(null);
    if (ballot.kind === "not-verified") { setResult({ ok: false, message: "Verify with GoodDollar first. Voting rights come with a verified wallet." }); return; }
    if (ballot.kind === "all-used") { setResult({ ok: false, message: "All of this wallet's votes are already on other projects. Move some to LearnIt on Flow State, then vote here." }); return; }
    try {
      let b: Ballot | null = ballot;
      if (ballot.kind === "needs-claim") {
        setClaiming(true);
        b = await claimRights();
        setClaiming(false);
        if (!b) { setResult({ ok: false, message: "Your voting rights are being set up. Tap again in a moment." }); return; }
        if (b.kind === "already-voted") return;
        if (b.kind !== "none-to-add") { setResult({ ok: false, message: "Your voting rights are on, but there are no spare votes to place." }); return; }
      }
      await writeContractAsync({ address: COUNCIL, abi, functionName: "vote", chainId: celo.id, args: [b.votes] });
      setResult({ ok: true, message: "Thank you! Your vote for LearnIt is in." });
    } catch (e) {
      setClaiming(false);
      setResult({ ok: false, message: e instanceof ApiError ? e.message : friendlyError(e) });
      void refetch(); // the chain read that fed this ballot may now be stale either way
    }
  }

  // A vote is a vote: one label for everyone. How many votes the tap places is worked out in the ballot, not shown.
  const label = voted ? "Voted" : "Vote for LearnIt";
  /** The same action in few words, for a button that sits beside text or inside a slide. */
  const shortLabel = voted ? "Voted" : "Vote";
  const ask = "Back LearnIt on Flow State.";
  return { voted: !!voted, ballot, checking, isPending, claiming, result, onVote, label, shortLabel, ask };
}

/** A one-tap ballot for the GoodDollar Flow Council LearnIt is listed in. Works with any connected
 *  wallet (embedded or external). Once this wallet has voted it shrinks to a single "Voted" line. */
export function VoteCard() {
  const v = useVote();
  // Once this wallet has voted the card is gone, and it stays out of the way until the chain has been read so it never flashes for someone who already voted.
  if (v.voted || !v.ballot) return null;
  return (
    <Card className="p-4">
      <h2 className="text-[15px] font-semibold text-ink">Vote for LearnIt</h2>
      <p className="mt-0.5 text-xs text-muted">{v.ask}</p>
      <Button onClick={v.onVote} loading={v.isPending || v.checking || v.claiming} disabled={!v.ballot} icon={Award} block className="mt-3">{v.label}</Button>
      {v.claiming && <p className="mt-2 text-xs text-muted">Sign the free message in your wallet.</p>}
      {v.isPending && <p className="mt-2 text-xs text-muted">Check your wallet app. If it opened but shows nothing after a few seconds, close and reopen it, then try again.</p>}
      {v.result && !v.result.ok && <Notice tone="danger" className="mt-3">{v.result.message}</Notice>}
    </Card>
  );
}

/** The vote on the profile: the card while this wallet can still vote, and one quiet line of its own once it has. Never part of the invite card. */
export function VoteStatus() {
  const v = useVote();
  if (!v.ballot) return null; // not read from the chain yet, or no wallet
  if (!v.voted) return <VoteCard />;
  return (
    <Card className="px-4 py-3.5">
      <p className="flex items-center gap-2 text-sm font-medium text-ink"><Check size={16} aria-hidden className="text-sage-700" /> You voted for LearnIt</p>
    </Card>
  );
}
