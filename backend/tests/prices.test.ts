import { describe, it, expect } from "vitest";
import { parsePrices, fmtUsd, getPrices } from "../src/prices";

describe("parsePrices", () => {
  it("reads both prices", () => expect(parsePrices({ celo: { usd: 0.05 }, gooddollar: { usd: 0.0001 } })).toEqual({ celo: 0.05, gd: 0.0001 }));
  it("gives null for anything missing or wrong", () => {
    expect(parsePrices({ celo: { usd: "x" } })).toEqual({ celo: null, gd: null });
    expect(parsePrices(null)).toEqual({ celo: null, gd: null });
    expect(parsePrices({ celo: { usd: -1 } }).celo).toBeNull();
  });
});

describe("fmtUsd", () => {
  it("formats normal amounts", () => expect(fmtUsd(1248.5, 0.00011325)).toBe("$0.14"));
  it("shows dust as under a cent", () => expect(fmtUsd(10, 0.00011325)).toBe("< $0.01"));
  it("is $0 for nothing", () => expect(fmtUsd(0, 0.05)).toBe("$0"));
  it("is null without a price", () => expect(fmtUsd(5, null)).toBeNull());
  it("drops cents once large", () => expect(fmtUsd(100000, 0.05)).toBe("$5,000"));
});

describe("getPrices", () => {
  const ok = (v: unknown) => (async () => new Response(JSON.stringify(v))) as unknown as typeof fetch;
  it("caches for five minutes and keeps the last answer when the next call fails", async () => {
    const t = 10_000_000_000_000;
    expect(await getPrices(t, ok({ celo: { usd: 0.05 }, gooddollar: { usd: 0.0001 } }))).toEqual({ celo: 0.05, gd: 0.0001 });
    const boom = (async () => { throw new Error("down"); }) as unknown as typeof fetch;
    expect(await getPrices(t + 60_000, boom)).toEqual({ celo: 0.05, gd: 0.0001 });
    expect(await getPrices(t + 6 * 60_000, boom)).toEqual({ celo: 0.05, gd: 0.0001 });
  });
});
