import { encodeFunctionData, erc20Abi, parseUnits } from "viem";

/** One winner as the payout page and the Safe batch need them. */
export type PayoutWinner = { rank: number; name: string; wallet: `0x${string}`; prizeG: number; verified: boolean; flagged: boolean; paid: boolean };

/** The day the payout opens: two UTC days after the last contest day, when every day has closed (same rule as scripts/finalize-contest.mts). */
export const payoutOpens = (end: string, addDays: (d: string, n: number) => string) => addDays(end, 2);

/** Who still gets paid: people who are verified, not flagged and not paid yet. Paid people drop out, so a second batch can never pay anyone twice. */
export const toPay = (winners: PayoutWinner[]) => winners.filter((w) => w.verified && !w.flagged && !w.paid);

/**
 * A file the Safe app's Transaction Builder reads: one plain G$ transfer per winner, sent from the Safe.
 * Amounts are in wei (18 decimals). The Safe signers review it before anything moves.
 */
export function safeBatch(token: `0x${string}`, winners: PayoutWinner[], chainId: number, name = "LearnIt contest prizes", now = Date.now()) {
  return {
    version: "1.0",
    chainId: String(chainId),
    createdAt: now,
    meta: { name, description: `${winners.length} G$ transfers to contest winners` },
    transactions: winners.map((w) => ({
      to: token,
      value: "0",
      data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [w.wallet, parseUnits(String(w.prizeG), 18)] }),
    })),
  };
}
