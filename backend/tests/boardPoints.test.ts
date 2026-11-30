import { describe, expect, it } from "vitest";
import { CLAIM_POINTS, REFERRAL_CAP, REFERRAL_POINTS, claimPoints, invitedInOrder, partsOf, referralPoints, totalOf } from "../src/boardPoints";

describe("invitedInOrder: swaps and rings of friends do not count", () => {
  const day = (n: number) => new Date(Date.UTC(2026, 11, n, 12));
  it("counts an invite where the inviter joined first", () => {
    expect(invitedInOrder(day(1), day(2))).toBe(true);
  });
  it("does not count one where the invited person joined first", () => {
    expect(invitedInOrder(day(2), day(1))).toBe(false);
  });
  it("blocks a swap: A invites B and B invites A, so exactly one of the two is out of order", () => {
    const a = day(1), b = day(2);
    expect([invitedInOrder(a, b), invitedInOrder(b, a)]).toEqual([true, false]);
  });
  it("blocks a ring of friends: somebody is always invited by an account newer than their own", () => {
    const joined = [day(1), day(2), day(3), day(4)];
    const results = joined.map((invitee, i) => invitedInOrder(joined[(i + joined.length - 1) % joined.length], invitee)); // A->B->C->D->A
    expect(results.every(Boolean)).toBe(false);
    expect(results.filter(Boolean)).toHaveLength(3);
  });
  it("does not count two accounts made at the same moment, or an account that cannot be found", () => {
    expect(invitedInOrder(day(1), day(1))).toBe(false);
    expect(invitedInOrder(undefined, day(1))).toBe(false);
    expect(invitedInOrder(day(1), undefined)).toBe(false);
  });
});

describe("board points", () => {
  it("gives 1 point for each claim day", () => {
    expect(CLAIM_POINTS).toBe(1);
    expect(claimPoints(0)).toBe(0);
    expect(claimPoints(9)).toBe(9);
  });

  it("gives 10 points for each counted referral, up to 5 people", () => {
    expect(REFERRAL_POINTS).toBe(10);
    expect(REFERRAL_CAP).toBe(5);
    expect(referralPoints(0)).toBe(0);
    expect(referralPoints(2)).toBe(20);
    expect(referralPoints(5)).toBe(50);
    expect(referralPoints(10)).toBe(50);
  });

  it("adds lessons, claims and referrals into one total", () => {
    const p = partsOf(52, 9, 2);
    expect(p).toEqual({ lessons: 52, claims: 9, referrals: 20 });
    expect(totalOf(p)).toBe(81);
  });

  it("ignores negative, fractional and non-numeric input", () => {
    expect(partsOf(-5, -1, -2)).toEqual({ lessons: 0, claims: 0, referrals: 0 });
    expect(partsOf(10.9, 2.7, 1.9)).toEqual({ lessons: 10, claims: 2, referrals: 10 });
    expect(partsOf(NaN, Infinity, NaN)).toEqual({ lessons: 0, claims: 0, referrals: 0 });
  });

  it("keeps everyone on the board: a learner with only lesson points still scores", () => {
    expect(totalOf(partsOf(1, 0, 0))).toBe(1);
  });
});
