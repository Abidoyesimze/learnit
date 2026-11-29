import { describe, expect, it } from "vitest";
import { CLAIM_POINTS, REFERRAL_CAP, REFERRAL_POINTS, claimPoints, partsOf, referralPoints, totalOf } from "../src/boardPoints";

describe("board points", () => {
  it("gives 1 point for each claim day", () => {
    expect(CLAIM_POINTS).toBe(1);
    expect(claimPoints(0)).toBe(0);
    expect(claimPoints(9)).toBe(9);
  });

  it("gives 5 points for each counted referral, up to 3 people", () => {
    expect(REFERRAL_POINTS).toBe(5);
    expect(REFERRAL_CAP).toBe(3);
    expect(referralPoints(0)).toBe(0);
    expect(referralPoints(2)).toBe(10);
    expect(referralPoints(3)).toBe(15);
    expect(referralPoints(10)).toBe(15);
  });

  it("adds lessons, claims and referrals into one total", () => {
    const p = partsOf(207, 9, 2);
    expect(p).toEqual({ lessons: 207, claims: 9, referrals: 10 });
    expect(totalOf(p)).toBe(226);
  });

  it("ignores negative, fractional and non-numeric input", () => {
    expect(partsOf(-5, -1, -2)).toEqual({ lessons: 0, claims: 0, referrals: 0 });
    expect(partsOf(10.9, 2.7, 1.9)).toEqual({ lessons: 10, claims: 2, referrals: 5 });
    expect(partsOf(NaN, Infinity, NaN)).toEqual({ lessons: 0, claims: 0, referrals: 0 });
  });

  it("keeps everyone on the board: a learner with only lesson points still scores", () => {
    expect(totalOf(partsOf(1, 0, 0))).toBe(1);
  });
});
