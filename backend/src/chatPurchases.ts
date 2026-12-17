/** One credit pack purchase: the G$ (wei) that reached the treasury, who paid (the GoodDollar identity) and when. */
export type PurchaseRow = { amount: string | null; root: string; createdAt: Date };

export type PurchaseStats = {
  /** All time, G$ wei as decimal strings. */
  totalWei: string; purchases: number; buyers: number;
  /** The last 30 days. */
  totalWei30d: string; purchases30d: number; buyers30d: number;
  /** Average pack: total over purchases, 0 when there are none. */
  avgWei: string;
  /** One entry per day in the window: what was spent that day, and the running total up to the end of that day (including anything before the window). */
  days: { date: string; wei: string; total: string }[];
};

/**
 * Actual G$ spent on credits, accumulated. Read straight from the purchase records, so it is what reached the treasury, not a price list times a count.
 * `dates` are the YYYY-MM-DD days to report (UTC), oldest first.
 */
export function purchaseStats(rows: PurchaseRow[], dates: string[]): PurchaseStats {
  const wei = (r: PurchaseRow) => { try { return BigInt(r.amount ?? "0"); } catch { return 0n; } };
  const dayOf = (r: PurchaseRow) => r.createdAt.toISOString().slice(0, 10);
  const first = dates[0] ?? "";
  let total = 0n, total30 = 0n, before = 0n, n30 = 0;
  const buyers = new Set<string>(), buyers30 = new Set<string>();
  const perDay = new Map(dates.map((d) => [d, 0n]));
  for (const r of rows) {
    const w = wei(r), d = dayOf(r);
    total += w; buyers.add(r.root);
    if (d >= first) { total30 += w; n30++; buyers30.add(r.root); perDay.set(d, (perDay.get(d) ?? 0n) + w); }
    else before += w;
  }
  let run = before;
  const days = dates.map((date) => { const w = perDay.get(date) ?? 0n; run += w; return { date, wei: w.toString(), total: run.toString() }; });
  return {
    totalWei: total.toString(), purchases: rows.length, buyers: buyers.size,
    totalWei30d: total30.toString(), purchases30d: n30, buyers30d: buyers30.size,
    avgWei: (rows.length ? total / BigInt(rows.length) : 0n).toString(),
    days,
  };
}
