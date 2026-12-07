import { describe, it, expect, vi, beforeEach } from "vitest";
import { encodeAbiParameters, encodeEventTopics, erc20Abi, parseUnits, getAddress } from "viem";

const GD = "0x62B8B11039FcfE5aB0C56E502b1C372A3d2a9c7A";
const SAFE = "0x32eE3537304f246B54Fe9921d4A24B509ee19831";
const ME = getAddress("0x1111111111111111111111111111111111111111");
const OTHER = getAddress("0x2222222222222222222222222222222222222222");
const ROOT = "0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

process.env.CHAT_PACK_PRICES_G = "100,450,1200";
process.env.ADMIN = SAFE;

// A tiny stand-in for the two tables, with the unique ref the real schema has.
type Entry = { root: string; delta: number; reason: string; settled: boolean; createdAt: Date };
const entries = new Map<string, Entry>();
let clock = Date.now();
const balances = new Map<string, number>();
const unique = () => Object.assign(new Error("dup"), { code: "P2002" });
vi.mock("@prisma/client", () => {
  class PrismaClientKnownRequestError extends Error { code = "P2002"; }
  return { Prisma: { PrismaClientKnownRequestError } };
});
vi.mock("../src/db", async () => {
  const { Prisma } = await import("@prisma/client");
  const tx = {
    creditEntry: {
      create: async ({ data }: { data: { ref: string; root: string; delta: number; reason: string; settled?: boolean } }) => {
        if (entries.has(data.ref)) throw Object.assign(new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "test" }), unique());
        entries.set(data.ref, { root: data.root, delta: data.delta, reason: data.reason, settled: data.settled ?? true, createdAt: new Date(clock) });
      },
      updateMany: async ({ where, data }: { where: { ref: string }; data: { settled: boolean } }) => { const e = entries.get(where.ref); if (e) e.settled = data.settled; return { count: e ? 1 : 0 }; },
      findMany: async ({ where }: { where: { root: string; reason: string; settled: boolean; createdAt: { lt: Date } } }) =>
        [...entries].filter(([, e]) => e.root === where.root && e.reason === where.reason && e.settled === where.settled && e.createdAt < where.createdAt.lt).map(([ref, e]) => ({ ref, ...e })),
    },
    chatCredits: {
      upsert: async ({ where, update }: { where: { root: string }; update: { balance: { increment: number } } }) => { balances.set(where.root, (balances.get(where.root) ?? 0) + update.balance.increment); },
      updateMany: async ({ where, data }: { where: { root: string; balance: { gte: number } }; data: { balance: { decrement: number } } }) => {
        const b = balances.get(where.root) ?? 0; if (b < where.balance.gte) return { count: 0 };
        balances.set(where.root, b - data.balance.decrement); return { count: 1 };
      },
      findUnique: async ({ where }: { where: { root: string } }) => (balances.has(where.root) ? { balance: balances.get(where.root) } : null),
    },
  };
  return { db: { ...tx, $transaction: async (fn: (t: typeof tx) => Promise<void>) => fn(tx) } };
});
const receipts = new Map<string, unknown>();
vi.mock("../src/identity", () => ({ publicClient: { getTransactionReceipt: async ({ hash }: { hash: string }) => { const r = receipts.get(hash); if (!r) throw new Error("not found"); return r; } } }));

const { parsePacks, packFor, creditPurchase, grantTrial, spend, settle, refund, refundStale, balanceOf, treasury, NoCredits, PurchaseError, STALE_MS } = await import("../src/chatCredits");
const { prepare } = await import("../src/chatAi");

const transfer = (token: string, from: string, to: string, g: string) => ({
  address: token, topics: encodeEventTopics({ abi: erc20Abi, eventName: "Transfer", args: { from: from as `0x${string}`, to: to as `0x${string}` } }),
  data: encodeAbiParameters([{ type: "uint256" }], [parseUnits(g, 18)]), blockNumber: 1n, transactionHash: "0x", logIndex: 0, blockHash: "0x", transactionIndex: 0, removed: false,
});
const hash = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as `0x${string}`;

beforeEach(() => { entries.clear(); balances.clear(); receipts.clear(); clock = Date.now(); });

describe("packs", () => {
  it("reads prices in order and refuses a bad list", () => {
    expect(parsePacks("100,450,1200")?.map((p) => [p.credits, p.priceG])).toEqual([[100, "100"], [500, "450"], [1500, "1200"]]);
    expect(parsePacks("100,450")).toBeNull();
    expect(parsePacks("100,abc,1200")).toBeNull();
    expect(parsePacks("")).toBeNull();
  });
  it("a payment buys the biggest pack it fully covers", () => {
    const packs = parsePacks("100,450,1200")!;
    expect(packFor(parseUnits("100", 18), packs)?.credits).toBe(100);
    expect(packFor(parseUnits("449", 18), packs)?.credits).toBe(100);
    expect(packFor(parseUnits("1200", 18), packs)?.credits).toBe(1500);
    expect(packFor(parseUnits("99", 18), packs)).toBeNull();
  });
});

describe("creditPurchase", () => {
  it("credits a G$ payment from this wallet to the treasury, once", async () => {
    receipts.set(hash(1), { status: "success", logs: [transfer(GD, ME, SAFE, "450")] });
    expect(await creditPurchase(ROOT, ME, hash(1))).toEqual({ credits: 500, already: false, balance: 500 });
    expect(await creditPurchase(ROOT, ME, hash(1))).toEqual({ credits: 0, already: true, balance: 500 });
  });
  it("ignores transfers to someone else, from someone else, or of another token", async () => {
    receipts.set(hash(2), { status: "success", logs: [transfer(GD, ME, OTHER, "450"), transfer(GD, OTHER, SAFE, "450"), transfer(OTHER, ME, SAFE, "450")] });
    await expect(creditPurchase(ROOT, ME, hash(2))).rejects.toBeInstanceOf(PurchaseError);
    expect(await balanceOf(ROOT)).toBe(0);
  });
  it("refuses a failed transaction and one it cannot see yet", async () => {
    receipts.set(hash(3), { status: "reverted", logs: [transfer(GD, ME, SAFE, "450")] });
    await expect(creditPurchase(ROOT, ME, hash(3))).rejects.toMatchObject({ status: 400 });
    await expect(creditPurchase(ROOT, ME, hash(4))).rejects.toMatchObject({ status: 404 });
  });
});

describe("spending", () => {
  it("the trial is given once, spending stops at zero, and a refund is given once", async () => {
    expect(await grantTrial(ROOT)).toBe(true);
    expect(await grantTrial(ROOT)).toBe(false);
    for (let i = 0; i < 5; i++) await spend(ROOT, 1, `m${i}`);
    await expect(spend(ROOT, 1, "m5")).rejects.toBeInstanceOf(NoCredits);
    await refund(ROOT, 1, "m4"); await refund(ROOT, 1, "m4");
    expect(await balanceOf(ROOT)).toBe(1);
  });
});

describe("lost credits", () => {
  it("a message the server never finished is refunded once it is stale, and only then", async () => {
    await grantTrial(ROOT);
    await spend(ROOT, 1, "answered"); await settle("answered");
    await spend(ROOT, 1, "lost"); // the server stopped here: no settle, no refund
    expect(await balanceOf(ROOT)).toBe(3);
    expect(await refundStale(ROOT, clock + 60_000)).toBe(0); // may still be in flight
    expect(await refundStale(ROOT, clock + STALE_MS + 1)).toBe(1);
    expect(await refundStale(ROOT, clock + STALE_MS + 1)).toBe(0);
    expect(await balanceOf(ROOT)).toBe(4);
  });
  it("a message already refunded on failure is not refunded again", async () => {
    await grantTrial(ROOT);
    await spend(ROOT, 1, "failed"); await refund(ROOT, 1, "failed");
    expect(await refundStale(ROOT, clock + STALE_MS + 1)).toBe(0);
    expect(await balanceOf(ROOT)).toBe(5);
  });
});

describe("treasury", () => {
  it("is always the Admin Safe", () => {
    expect(treasury()).toBe(SAFE);
    process.env.ADMIN = OTHER;
    expect(treasury()).toBe(SAFE);
    process.env.ADMIN = SAFE;
  });
});

describe("prepare", () => {
  it("starts with a learner message, keeps the last turns and trims each one", () => {
    const turns = [{ role: "assistant" as const, text: "Bonjour !" }, ...Array.from({ length: 20 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", text: `t${i}` }))];
    const out = prepare(turns);
    expect(out[0].role).toBe("user");
    expect(out.length).toBeLessThanOrEqual(12);
    expect(prepare([{ role: "user", text: "x".repeat(900) }])[0].content).toHaveLength(500);
  });
});
