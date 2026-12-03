import { describe, it, expect, vi, beforeEach } from "vitest";

const s = vi.hoisted(() => ({ cursor: null as bigint | null, head: 0n, calls: 0, created: 0, boom: false }));
vi.mock("../src/chain", () => ({ ADDR: { streakVault: "0x00000000000000000000000000000000000000aa" } }));
vi.mock("../src/abis", () => ({ streakVaultAbi: [] }));
vi.mock("../src/identity", () => ({
  publicClient: {
    getBlockNumber: async () => s.head,
    getContractEvents: async () => { s.calls++; if (s.boom) throw new Error("RPC Request failed."); return []; },
  },
}));
vi.mock("../src/db", () => ({
  db: {
    chainCursor: {
      findUnique: async () => (s.cursor === null ? null : { block: s.cursor }),
      upsert: async ({ create }: { create: { block: bigint } }) => { if (s.cursor === null) s.cursor = create.block; },
      updateMany: async ({ where, data }: { where: { block: { lt: bigint } }; data: { block: bigint } }) => { if (s.cursor !== null && s.cursor < where.block.lt) s.cursor = data.block; },
    },
    stakeEvent: { createMany: async () => { s.created++; } },
  },
}));

import { syncStakeEvents } from "../src/stakeIndex";
const CHUNK = 5_000n;
beforeEach(() => { s.cursor = 1_000_000n; s.head = 1_000_000n + 3n + 200_000n; s.calls = 0; s.created = 0; s.boom = false; });

describe("syncStakeEvents with a chunk cap", () => {
  it("reads no more than the cap in one call and moves the saved position forward by exactly that much", async () => {
    const done = await syncStakeEvents(Infinity, 8);
    expect(done).toBe(false);
    expect(s.calls).toBe(8);
    expect(s.cursor).toBe(1_000_000n + 8n * CHUNK);
  });
  it("catches up over several capped calls without skipping or repeating blocks", async () => {
    let calls = 0;
    while (!(await syncStakeEvents(Infinity, 8))) { calls++; if (calls > 20) throw new Error("never finished"); }
    expect(calls).toBe(4); // 200,000 blocks is 40 chunks, 8 at a time: four capped calls, then the fifth finishes
    expect(s.calls).toBe(40);
    expect(s.cursor).toBe(s.head - 3n);
  });
  it("respects a cap that is not a multiple of the batch of six", async () => {
    await syncStakeEvents(Infinity, 8);
    expect(s.calls).toBe(8); // six at once, then two
    s.calls = 0;
    await syncStakeEvents(Infinity, 3);
    expect(s.calls).toBe(3);
  });
  it("reads only the new blocks and reports done when it is nearly caught up", async () => {
    s.head = 1_000_000n + 3n + 2_000n;
    expect(await syncStakeEvents(Infinity, 8)).toBe(true);
    expect(s.calls).toBe(1);
    expect(s.cursor).toBe(s.head - 3n);
  });
  it("without a cap it still reads everything, as before", async () => {
    expect(await syncStakeEvents()).toBe(true);
    expect(s.calls).toBe(40);
  });
  it("leaves the saved position alone when a read fails", async () => {
    s.boom = true;
    await expect(syncStakeEvents(Infinity, 8)).rejects.toThrow("RPC Request failed.");
    expect(s.cursor).toBe(1_000_000n);
  });
});
