import { describe, it, expect, vi, beforeEach } from "vitest";
import type { User } from "@prisma/client";

const days: { date: string; frozen: boolean }[] = [];
const writes = { created: [] as string[], decremented: 0 };

vi.mock("../src/db", () => ({
  db: {
    streakDay: {
      findMany: async ({ where }: { where: { date?: { in: string[] } } }) => days.filter((d) => !where.date || where.date.in.includes(d.date)),
      create: ({ data }: { data: { date: string; frozen: boolean } }) => { writes.created.push(data.date); days.push({ date: data.date, frozen: data.frozen }); return data; },
    },
    user: { update: () => { writes.decremented++; return {}; } },
    $transaction: async (ops: unknown[]) => ops,
  },
}));
vi.mock("../src/identity", () => ({ publicClient: {} }));
vi.mock("../src/stakeIndex", () => ({ syncStakeEvents: vi.fn(), topUpStakeEvents: vi.fn(), indexedStakers: vi.fn() }));

const { applyMercyDays, progressFor } = await import("../src/cohorts");

// A 7-day cohort from Mon 2026-11-02 00:00 UTC. The learner (UTC) missed only the last day, Sunday 11-08, and has not
// opened the app since, so nothing in the app backfilled it: this is the case the finalize script has to catch.
// (A miss earlier in the week is backfilled by the app itself the next time the learner opens it.)
const start = Date.UTC(2026, 10, 2) / 1000, end = start + 7 * 86400;
const user = { id: "u1", timezone: "UTC", streakFreezes: 1 } as User;

beforeEach(() => {
  days.length = 0;
  writes.created.length = 0;
  writes.decremented = 0;
  for (const d of ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"]) days.push({ date: d, frozen: false });
});

describe("applyMercyDays", () => {
  it("a dry run reports the freeze it would use and writes nothing", async () => {
    expect(await applyMercyDays(user, start, end, { dryRun: true })).toBe(1);
    expect(writes).toEqual({ created: [], decremented: 0 });
    const p = await progressFor(user, start, end);
    expect(p.completed + 1).toBe(7); // what the finalize script's dry run prints
  });

  it("a real run fills the missed day with a frozen streak day and spends the freeze", async () => {
    expect(await applyMercyDays(user, start, end)).toBe(1);
    expect(writes).toEqual({ created: ["2026-11-08"], decremented: 1 });
    const p = await progressFor(user, start, end);
    expect(p.completed).toBe(7);
    expect(p.frozen).toEqual([false, false, false, false, false, false, true]);
  });

  it("does nothing without a banked freeze", async () => {
    expect(await applyMercyDays({ ...user, streakFreezes: 0 }, start, end)).toBe(0);
    expect(writes.created).toEqual([]);
  });
});
