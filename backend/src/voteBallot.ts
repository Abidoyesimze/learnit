/**
 * What the vote button should do for one wallet, worked out from what the Flow State council says about it.
 * The council contract is the same every epoch. Each epoch it adds 10 votes to voters who used more than 80% of theirs,
 * so the number of votes a wallet has keeps growing. Nothing here knows which epoch it is: any vote not yet placed is
 * "spare", and spare votes go to LearnIt. The button therefore comes back by itself whenever a new epoch gives a wallet more votes.
 */
export type VoteEntry = { recipient: `0x${string}`; amount: bigint };
export type BallotKind = "none-to-add" | "top-up" | "already-voted" | "needs-claim" | "not-verified" | "all-used";
export type Ballot = { kind: BallotKind; votes: VoteEntry[] };

export function planBallot(i: {
  votingPower: bigint;
  current: VoteEntry[];
  learnit: `0x${string}`;
  /** Only read when the wallet has no voting power: whether it is GoodDollar verified and so can claim voting rights. */
  verified: boolean;
}): Ballot {
  const mine = i.learnit.toLowerCase();
  const existing = i.current.find((v) => v.recipient.toLowerCase() === mine)?.amount ?? 0n;
  const others = i.current.filter((v) => v.recipient.toLowerCase() !== mine);
  const used = others.reduce((s, v) => s + v.amount, 0n);
  const spare = i.votingPower - used - existing;

  if (existing > 0n) {
    // Voted before: top up with whatever is spare now, and stay done when nothing is.
    if (spare <= 0n) return { kind: "already-voted", votes: [] };
    return { kind: "top-up", votes: [...others, { recipient: i.learnit, amount: existing + spare }] };
  }
  if (i.votingPower === 0n) return { kind: i.verified ? "needs-claim" : "not-verified", votes: [] };
  if (spare <= 0n) return { kind: "all-used", votes: [] };
  return { kind: "none-to-add", votes: [...others, { recipient: i.learnit, amount: spare }] };
}
