import { describe, expect, it } from "vitest";
import { planBallot } from "../src/voteBallot";

const L = "0x6dd5bf59F6bc4b2776c6891bF5C54198BFFA14C3" as const;
const X = "0x00000000000000000000000000000000000000aa" as const;
const plan = (votingPower: bigint, current: { recipient: `0x${string}`; amount: bigint }[] = [], verified = true) => planBallot({ votingPower, current, learnit: L, verified });

describe("planBallot", () => {
  it("puts all of a new voter's votes on LearnIt", () => {
    expect(plan(20n)).toEqual({ kind: "none-to-add", votes: [{ recipient: L, amount: 20n }] });
  });
  it("tops up a voter who has spare votes in a new epoch, and keeps their other votes", () => {
    const r = plan(30n, [{ recipient: L, amount: 10n }, { recipient: X, amount: 5n }]);
    expect(r.kind).toBe("top-up");
    expect(r.votes).toEqual([{ recipient: X, amount: 5n }, { recipient: L, amount: 25n }]);
  });
  it("is done when every vote is placed, whatever the epoch", () => {
    expect(plan(30n, [{ recipient: L, amount: 30n }]).kind).toBe("already-voted");
    expect(plan(20n, [{ recipient: L, amount: 20n }]).kind).toBe("already-voted");
  });
  it("comes back when the next epoch adds 10 more votes", () => {
    expect(plan(40n, [{ recipient: L, amount: 30n }])).toEqual({ kind: "top-up", votes: [{ recipient: L, amount: 40n }] });
  });
  it("matches the wallet's address in any letter case", () => {
    expect(plan(20n, [{ recipient: L.toLowerCase() as `0x${string}`, amount: 20n }]).kind).toBe("already-voted");
  });
  it("says all-used when other projects hold every vote", () => {
    expect(plan(20n, [{ recipient: X, amount: 20n }]).kind).toBe("all-used");
  });
  it("asks a verified wallet with no voting power to claim, and an unverified one to verify", () => {
    expect(plan(0n).kind).toBe("needs-claim");
    expect(plan(0n, [], false).kind).toBe("not-verified");
  });
});
