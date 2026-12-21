import { erc20Abi, formatUnits, parseUnits } from "viem";
import { db } from "../db";
import { adminFail, requireAdmin } from "../adminAuth";
import { ADDR } from "../chain";
import { ADMIN_SAFE } from "../chatCredits";
import { rankedContest } from "../contest";
import { CONTEST_PRIZE_G, PRIZE_RANKS, addDays, contestWindow, prizeAmounts, utcDay } from "../contestRules";
import { publicClient, readVerification } from "../identity";
import { isVerifiedNow } from "../verifiedGate";
import { payoutOpens, type PayoutWinner } from "../contestPayout";

export type AdminPayout = {
  contest: { start: string; end: string; ended: boolean };
  /** "locked" until every contest day has closed; "open" after. */
  state: "locked" | "open";
  opens: string;
  safe: `0x${string}`;
  totalG: number;
  safeG: number;
  winners: PayoutWinner[];
};

const noStore = { "cache-control": "no-store" };

/** Has the Safe already sent this wallet at least its prize in G$ since the contest ended? Blockscout lists the transfers; no payout record is kept in our database. */
async function alreadyPaid(wallet: string, prizeG: number, since: string): Promise<boolean> {
  try {
    const res = await fetch(`https://celo.blockscout.com/api/v2/addresses/${wallet}/token-transfers?type=ERC-20&token=${ADDR.gd}`, { headers: { accept: "application/json" } });
    if (!res.ok) return false;
    const data = (await res.json()) as { items?: { from?: { hash?: string }; to?: { hash?: string }; timestamp?: string; total?: { value?: string } }[] };
    const need = parseUnits(String(prizeG), 18);
    return (data.items ?? []).some((t) =>
      t.from?.hash?.toLowerCase() === ADMIN_SAFE.toLowerCase() && t.to?.hash?.toLowerCase() === wallet.toLowerCase()
      && (t.timestamp ?? "") >= since && BigInt(t.total?.value ?? "0") >= need);
  } catch { return false; }
}

/** The contest winners, the Safe's G$ balance and who is already paid, for the Contest payout page. Admin wallet only. */
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const now = new Date();
    const today = utcDay(now);
    const w = contestWindow(today);
    const opens = payoutOpens(w.end, addDays);
    const state: AdminPayout["state"] = today >= opens && w.status === "ended" ? "open" : "locked";
    const asOf = state === "open" ? new Date(`${opens}T12:00:00Z`) : now; // once open, the ranking as it stood when every day was closed

    const { rows } = await rankedContest(w, asOf);
    const candidates = rows.filter((r) => r.qualified && r.prizeRank !== null).sort((a, b) => a.prizeRank! - b.prizeRank!);
    const amounts = prizeAmounts(CONTEST_PRIZE_G);

    const winners: PayoutWinner[] = [];
    for (const r of candidates) {
      if (winners.length >= PRIZE_RANKS) break;
      const user = await db.user.findUniqueOrThrow({ where: { id: r.userId } });
      const v = await readVerification(user.wallet as `0x${string}`);
      const verified = isVerifiedNow(v) && !!v.root;
      // Unverified people stay in the list (so the page can say why) but do not use up a prize place.
      if (!verified) { winners.push({ rank: 0, name: r.name, wallet: user.wallet as `0x${string}`, prizeG: 0, verified: false, flagged: user.flagged, paid: false }); continue; }
      if (user.flagged) { winners.push({ rank: 0, name: r.name, wallet: user.wallet as `0x${string}`, prizeG: 0, verified: true, flagged: true, paid: false }); continue; }
      const place = winners.filter((x) => x.rank > 0).length + 1;
      const prizeG = amounts[place - 1];
      const paid = state === "open" ? await alreadyPaid(user.wallet, prizeG, w.endsAt) : false;
      winners.push({ rank: place, name: r.name, wallet: user.wallet as `0x${string}`, prizeG, verified: true, flagged: false, paid });
    }

    const bal = ADDR.gd ? await publicClient.readContract({ address: ADDR.gd, abi: erc20Abi, functionName: "balanceOf", args: [ADMIN_SAFE] }) : 0n;
    const body: AdminPayout = {
      contest: { start: w.start, end: w.end, ended: w.status === "ended" }, state, opens, safe: ADMIN_SAFE,
      totalG: CONTEST_PRIZE_G, safeG: Number(formatUnits(bal, 18)), winners,
    };
    return Response.json(body, { headers: noStore });
  } catch (e) { return adminFail(e); }
}
