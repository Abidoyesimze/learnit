import { db } from "../db";
import { adminFail, requireAdmin } from "../adminAuth";
import { costUsd } from "../chatUsage";
import { purchaseStats, type PurchaseStats } from "../chatPurchases";

/** Real token use and cost from the usage log. Null until the chat_usage table exists and a reply has been logged. */
export type ChatCost = {
  replies30d: number; inputTokens30d: number; outputTokens30d: number; costUsd30d: number; costUsdAll: number;
  /** Average over the replies logged in the last 30 days. */
  avgCostPerReplyUsd: number;
  days: { date: string; costUsd: number }[];
};

export type AdminChat = {
  cost: ChatCost | null;
  /** Actual G$ spent on credit packs, accumulated, from the purchase records. */
  spent: PurchaseStats;
  generatedAt: string;
  /** The last 30 days, oldest first. `messages` counts credits spent, `people` the different people who spent one. */
  days: { date: string; messages: number; people: number }[];
  totals: {
    messages30d: number;
    people30d: number;
    /** Credits given back because the AI did not answer (or the request died). */
    refunds30d: number;
    /** Every message ever, and the people who ever sent one. */
    messagesAll: number;
    peopleAll: number;
    trialsGiven: number;
    purchases: number;
    /** G$ wei that reached the treasury from pack purchases, as a decimal string. */
    purchasedWei: string;
    /** Credits people hold now: what they have paid for or been given and not yet used. */
    creditsHeld: number;
    holders: number;
  };
};

const DAY = 86_400_000;
const noStore = { "cache-control": "no-store" };

/** Chat usage for the admin page: messages per day, who is using it, credits held, and what was bought. Admin wallet only. */
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10);
    const start = new Date(Date.parse(today) - 29 * DAY);
    const [recent, byReason, spenders, held, purchases] = await Promise.all([
      db.creditEntry.findMany({ where: { createdAt: { gte: start }, reason: { in: ["message", "minute", "refund"] } }, select: { createdAt: true, reason: true, root: true }, take: 100_000 }),
      db.creditEntry.groupBy({ by: ["reason"], _count: { _all: true } }),
      db.creditEntry.findMany({ where: { reason: { in: ["message", "minute"] } }, distinct: ["root"], select: { root: true } }),
      db.chatCredits.aggregate({ _sum: { balance: true }, _count: { _all: true }, where: { balance: { gt: 0 } } }),
      db.creditEntry.findMany({ where: { reason: "purchase" }, select: { amount: true, root: true, createdAt: true }, orderBy: { createdAt: "asc" } }),
    ]);

    const perDay = new Map<string, { messages: number; people: Set<string> }>();
    for (let i = 0; i < 30; i++) perDay.set(new Date(start.getTime() + i * DAY).toISOString().slice(0, 10), { messages: 0, people: new Set() });
    let refunds30d = 0;
    const people30d = new Set<string>();
    for (const e of recent) {
      if (e.reason === "refund") { refunds30d++; continue; }
      const d = perDay.get(e.createdAt.toISOString().slice(0, 10));
      if (!d) continue;
      d.messages++; d.people.add(e.root); people30d.add(e.root);
    }
    const count = (reason: string) => byReason.find((r) => r.reason === reason)?._count._all ?? 0;
    const days = [...perDay].map(([date, v]) => ({ date, messages: v.messages, people: v.people.size }));
    const purchasedWei = purchases.reduce((t, p) => t + BigInt(p.amount ?? "0"), 0n);

    const cost = await loadCost(start, days.map((d) => d.date));
    return Response.json({
      cost,
      spent: purchaseStats(purchases, days.map((d) => d.date)),
      generatedAt: new Date(now).toISOString(),
      days,
      totals: {
        messages30d: days.reduce((t, d) => t + d.messages, 0), people30d: people30d.size, refunds30d,
        messagesAll: count("message") + count("minute"), peopleAll: spenders.length, trialsGiven: count("trial"),
        purchases: count("purchase"), purchasedWei: purchasedWei.toString(),
        creditsHeld: held._sum.balance ?? 0, holders: held._count._all,
      },
    } satisfies AdminChat, { headers: noStore });
  } catch (e) { return adminFail(e); }
}

async function loadCost(start: Date, dates: string[]): Promise<ChatCost | null> {
  try {
    const [rows, all] = await Promise.all([
      db.chatUsage.findMany({ where: { createdAt: { gte: start } }, select: { createdAt: true, inputTokens: true, outputTokens: true }, take: 100_000 }),
      db.chatUsage.aggregate({ _sum: { inputTokens: true, outputTokens: true } }),
    ]);
    const perDay = new Map(dates.map((d) => [d, 0]));
    let input = 0, output = 0;
    for (const r of rows) {
      input += r.inputTokens; output += r.outputTokens;
      const k = r.createdAt.toISOString().slice(0, 10);
      perDay.set(k, (perDay.get(k) ?? 0) + costUsd(r.inputTokens, r.outputTokens));
    }
    const cost30 = costUsd(input, output);
    return {
      replies30d: rows.length, inputTokens30d: input, outputTokens30d: output, costUsd30d: cost30,
      costUsdAll: costUsd(all._sum.inputTokens ?? 0, all._sum.outputTokens ?? 0),
      avgCostPerReplyUsd: rows.length ? cost30 / rows.length : 0,
      days: [...perDay].map(([date, c]) => ({ date, costUsd: c })),
    };
  } catch {
    return null; // the table is not there yet (run db:push) or the read failed
  }
}
