import { describe, expect, it } from "vitest";
import { purchaseStats } from "../src/chatPurchases";

const G = (n: number) => (BigInt(n) * 10n ** 18n).toString();
const row = (amount: string | null, root: string, iso: string) => ({ amount, root, createdAt: new Date(iso) });
const dates = ["2026-12-14", "2026-12-15", "2026-12-16"];

describe("purchaseStats", () => {
  it("adds up the actual G$ that reached the treasury, all time and in the window", () => {
    const s = purchaseStats([row(G(100), "a", "2026-12-01T10:00:00Z"), row(G(450), "b", "2026-12-15T10:00:00Z"), row(G(100), "a", "2026-12-16T09:00:00Z")], dates);
    expect(s.totalWei).toBe(G(650));
    expect(s.purchases).toBe(3);
    expect(s.buyers).toBe(2);
    expect(s.totalWei30d).toBe(G(550));
    expect(s.purchases30d).toBe(2);
    expect(s.buyers30d).toBe(2);
    expect(s.avgWei).toBe(((BigInt(650) * 10n ** 18n) / 3n).toString());
  });
  it("gives the daily amount and a running total that starts from what was spent before the window", () => {
    const s = purchaseStats([row(G(100), "a", "2026-12-01T10:00:00Z"), row(G(450), "b", "2026-12-15T10:00:00Z"), row(G(100), "a", "2026-12-16T09:00:00Z")], dates);
    expect(s.days.map((d) => d.wei)).toEqual([G(0), G(450), G(100)]);
    expect(s.days.map((d) => d.total)).toEqual([G(100), G(550), G(650)]);
  });
  it("counts a buyer once however many packs they bought", () => {
    const s = purchaseStats([row(G(100), "a", "2026-12-15T10:00:00Z"), row(G(100), "a", "2026-12-16T10:00:00Z")], dates);
    expect(s.buyers).toBe(1);
    expect(s.purchases).toBe(2);
  });
  it("is zero with no purchases, and ignores a missing or bad amount", () => {
    const empty = purchaseStats([], dates);
    expect(empty.totalWei).toBe("0");
    expect(empty.avgWei).toBe("0");
    expect(empty.days.every((d) => d.total === "0")).toBe(true);
    const odd = purchaseStats([row(null, "a", "2026-12-15T10:00:00Z"), row("not a number", "b", "2026-12-15T10:00:00Z")], dates);
    expect(odd.totalWei).toBe("0");
    expect(odd.purchases).toBe(2);
  });
});
