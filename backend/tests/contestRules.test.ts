import { describe, it, expect } from "vitest";
import { CONTEST_DAYS, DEFAULT_SHARES, adviceFor, CONTEST_PRIZE_G, type AdviceInput, MIN_CLAIM_DAYS, MIN_DAYS, MIN_REFERRALS, PRIZE_RANKS, contestStarts, contestWindow, lastEndedWindow, needs, prizeAmounts, qualified, rankContest, windowStarting } from "../src/contestRules";

process.env.CONTEST_EXTRA_DAYS = ""; // these tests describe plain 14-day contests; extensions have their own tests below
const A = ["2026-11-30", "2027-01-11"]; // two contests, with a gap of four weeks between them

describe("contestStarts: contests run only on the scheduled dates", () => {
  it("reads a comma-separated list, earliest first", () => {
    expect(contestStarts("2027-01-11, 2026-11-30")).toEqual(["2026-11-30", "2027-01-11"]);
  });
  it("leaves out anything that is not a date", () => {
    expect(contestStarts("soon,2026-11-30,2026-13-45,")).toEqual(["2026-11-30"]);
  });
  it("leaves out a date that falls inside the 14 days of the contest before it", () => {
    expect(contestStarts("2026-11-30,2026-12-10,2026-12-14")).toEqual(["2026-11-30", "2026-12-14"]);
  });
  it("falls back to the first scheduled date when the list is empty", () => {
    expect(contestStarts("")).toEqual(["2026-11-30"]);
  });
});

describe("contestWindow: a contest does not start when the last one ends", () => {
  it("is the first contest, live, on its first day", () => {
    const w = contestWindow("2026-11-30", A);
    expect(w).toMatchObject({ index: 0, start: "2026-11-30", end: "2026-12-13", status: "live" });
    expect(w.dates).toHaveLength(CONTEST_DAYS);
  });
  it("is still live on its last day", () => {
    expect(contestWindow("2026-12-13", A)).toMatchObject({ index: 0, status: "live" });
  });
  it("is the next contest, upcoming, the day after the first ends: nothing starts by itself", () => {
    expect(contestWindow("2026-12-14", A)).toMatchObject({ index: 1, start: "2027-01-11", status: "upcoming" });
    expect(contestWindow("2026-12-27", A)).toMatchObject({ index: 1, start: "2027-01-11", status: "upcoming" });
  });
  it("goes live on the scheduled day, not before", () => {
    expect(contestWindow("2027-01-10", A).status).toBe("upcoming");
    expect(contestWindow("2027-01-11", A)).toMatchObject({ index: 1, status: "live", end: "2027-01-24" });
  });
  it("shows the first contest as upcoming before it starts", () => {
    expect(contestWindow("2026-11-27", A)).toMatchObject({ index: 0, start: "2026-11-30", status: "upcoming" });
  });
  it("shows the last contest as ended once nothing else is scheduled", () => {
    expect(contestWindow("2027-02-01", A)).toMatchObject({ index: 1, start: "2027-01-11", status: "ended" });
  });
  it("says when the contest is over", () => {
    expect(contestWindow("2026-12-01", A).endsAt).toBe("2026-12-14T00:00:00.000Z");
  });
});

describe("windowStarting and lastEndedWindow", () => {
  it("finds a contest by the day it started, and nothing for any other day", () => {
    expect(windowStarting("2026-11-30", "2026-12-20", A)).toMatchObject({ index: 0, end: "2026-12-13", status: "ended" });
    expect(windowStarting("2027-01-11", "2026-12-20", A)).toMatchObject({ index: 1, status: "upcoming" });
    expect(windowStarting("2026-12-14", "2026-12-20", A)).toBeNull(); // would have been the second contest if they ran back to back
  });
  it("picks the contest that has just ended, and none before one has", () => {
    expect(lastEndedWindow("2026-12-14", A)).toMatchObject({ index: 0, start: "2026-11-30" });
    expect(lastEndedWindow("2026-12-13", A)).toBeNull();
    expect(lastEndedWindow("2027-02-01", A)).toMatchObject({ index: 1, start: "2027-01-11" });
  });
});

describe("qualifying for a prize: learning and inviting both", () => {
  const on = needs(true);
  const done = { days: 7, claimDays: 3, referrals: 1 };
  it("needs lessons on 7 days, G$ claims on 3 days and 1 counted invite", () => {
    expect(on).toEqual({ days: MIN_DAYS, claimDays: MIN_CLAIM_DAYS, referrals: MIN_REFERRALS });
    expect([MIN_DAYS, MIN_CLAIM_DAYS, MIN_REFERRALS]).toEqual([7, 3, 1]);
    expect(qualified(done, on)).toBe(true);
  });
  it("lessons alone do not win: no invite means no prize", () => {
    expect(qualified({ days: 14, claimDays: 14, referrals: 0 }, on)).toBe(false);
  });
  it("invites alone do not win: too few lesson days means no prize", () => {
    expect(qualified({ days: 6, claimDays: 14, referrals: 5 }, on)).toBe(false);
    expect(qualified({ days: 0, claimDays: 0, referrals: 5 }, on)).toBe(false);
  });
  it("needs the G$ claims too", () => {
    expect(qualified({ days: 14, claimDays: 2, referrals: 5 }, on)).toBe(false);
  });
  it("one more than the minimum is fine, and the days need not be in a row", () => {
    expect(qualified({ days: 8, claimDays: 4, referrals: 2 }, on)).toBe(true);
  });
  it("waives the invite while referrals are switched off, so a prize can still be won", () => {
    const off = needs(false);
    expect(off.referrals).toBe(0);
    expect(qualified({ days: 7, claimDays: 3, referrals: 0 }, off)).toBe(true);
    expect(qualified({ days: 6, claimDays: 3, referrals: 0 }, off)).toBe(false);
  });
});

describe("rankContest", () => {
  const e = (userId: string, points: number, days: number, qualified = false) => ({ userId, points, days, qualified });
  it("ranks everyone by points, then days, qualified or not", () => {
    const r = rankContest([e("c", 50, 3), e("a", 90, 3), e("b", 50, 4), e("d", 10, 2)]);
    expect(r.map((x) => [x.userId, x.rank])).toEqual([["a", 1], ["b", 2], ["c", 3], ["d", 4]]);
  });
  it("gives the prize place only to people who qualify, counting among them", () => {
    const r = rankContest([e("a", 90, 3, false), e("b", 80, 9, true), e("c", 70, 9, false), e("d", 60, 9, true), e("f", 10, 9, true)]);
    expect(r.map((x) => [x.userId, x.rank, x.prizeRank])).toEqual([["a", 1, null], ["b", 2, 1], ["c", 3, null], ["d", 4, 2], ["f", 5, 3]]);
  });
  it("nobody has a prize place when nobody qualifies", () => {
    expect(rankContest([e("a", 5, 1), e("b", 4, 1)]).every((x) => x.prizeRank === null)).toBe(true);
  });
  it("never flips the order between two equal people", () => {
    const one = rankContest([e("x", 20, 2), e("y", 20, 2)]).map((x) => x.userId);
    const two = rankContest([e("y", 20, 2), e("x", 20, 2)]).map((x) => x.userId);
    expect(one).toEqual(two);
  });
});

describe("prizeAmounts", () => {
  it("splits the pool across the top 10 by the shares and never goes over", () => {
    const p = prizeAmounts(1000);
    expect(p).toHaveLength(PRIZE_RANKS);
    expect(p[0]).toBe(150);
    expect(p.reduce((s, x) => s + x, 0)).toBeLessThanOrEqual(1000);
    expect(p.reduce((s, x) => s + x, 0)).toBeGreaterThan(999.8);
  });
  it("pays rank 1 the most and no rank more than the one before", () => {
    const p = prizeAmounts(500);
    for (let i = 1; i < p.length; i++) expect(p[i]).toBeLessThanOrEqual(p[i - 1]);
  });
  it("the default shares add up to 100", () => {
    expect(DEFAULT_SHARES.reduce((s, x) => s + x, 0)).toBe(100);
  });
  it("is all zeros with no pool", () => {
    expect(prizeAmounts(0).every((x) => x === 0)).toBe(true);
  });
});

describe("adviceFor: what to tell a person about their own contest", () => {
  const base: AdviceInput = {
    verified: true, progress: { days: 5, claimDays: 2, referrals: 0 }, need: needs(true), daysLeft: 6, todayLesson: false, todayClaim: false,
    qualified: false, prizeRank: null, points: 100, ahead: null, behind: null,
  };
  const a = (o: Partial<AdviceInput> = {}) => adviceFor({ ...base, ...o });

  it("sends an unverified person to verify", () => {
    expect(a({ verified: false })).toMatchObject({ kind: "next", cta: "verify" });
  });
  it("asks for a lesson first when the lesson days are the tightest", () => {
    // 2 lesson days needed with 6 left (room 4), 1 claim day needed (room 5), 1 friend needed (room 4): lessons come first on a tie
    expect(a()).toMatchObject({ kind: "next", cta: "lesson", text: "Do a lesson today. You need 2 more lesson days and have 6 days left." });
  });
  it("does not push a lesson that is already done today", () => {
    expect(a({ todayLesson: true })).toMatchObject({ cta: null, text: "Come back tomorrow for a lesson. You need 2 more lesson days." });
  });
  it("asks for a claim when that has the least room", () => {
    const r = a({ progress: { days: 7, claimDays: 0, referrals: 1 }, daysLeft: 3 });
    expect(r).toMatchObject({ kind: "next", cta: "claim", text: "Claim your daily UBI today. You need 3 more claim days." });
  });
  it("asks for an invite when that has the least room, judged on about 2 days for a friend to get going", () => {
    const r = a({ progress: { days: 7, claimDays: 3, referrals: 0 }, daysLeft: 2 });
    expect(r).toMatchObject({ kind: "next", cta: "invite" });
    expect(r.text).toBe("Invite a friend: they need to verify, claim and take a lesson. 2 days left.");
  });
  it("says a prize is out of reach once there are not enough days left", () => {
    const r = a({ progress: { days: 2, claimDays: 1, referrals: 0 }, daysLeft: 3 }); // needs 5 more lesson days in 3
    expect(r).toMatchObject({ kind: "out", cta: null });
    expect(r.text).toBe("Your points still count on Overall, and the next contest starts fresh.");
  });
  it("cannot invite anyone with a single day left", () => {
    expect(a({ progress: { days: 7, claimDays: 3, referrals: 0 }, daysLeft: 1 }).kind).toBe("out");
  });
  it("tells a leading qualifier by how much they lead", () => {
    expect(a({ qualified: true, prizeRank: 1, points: 300, behind: { points: 249 } })).toMatchObject({ kind: "qualified", cta: null, text: "You lead the qualifiers by 51 points." });
  });
  it("names the next qualifier ahead and the points to pass them", () => {
    expect(a({ qualified: true, prizeRank: 3, points: 300, ahead: { name: "Kofi", points: 350 } }).text).toBe("51 points to pass Kofi, the next qualifier ahead.");
  });
  it("explains a qualifier outside the prize places", () => {
    expect(a({ qualified: true, prizeRank: 11, points: 100, ahead: { name: "Nia", points: 110 } }).text).toBe("You qualify, but you are 11th of those who do. Pass Nia (11 points) to reach the prize places.");
  });
  it("uses singular words for one", () => {
    expect(a({ qualified: true, prizeRank: 2, points: 100, ahead: { name: "Nia", points: 100 } }).text).toBe("1 point to pass Nia, the next qualifier ahead.");
  });
});

describe("the prize", () => {
  it("is a fixed 400,000 G$ (about $50 at the 30 Nov 2026 price of roughly 8,000 G$ to the dollar), with no setting to change it", () => {
    expect(CONTEST_PRIZE_G).toBe(400_000);
  });
  it("splits 400,000 G$ across the top 10 exactly", () => {
    const parts = prizeAmounts(CONTEST_PRIZE_G);
    expect(parts).toEqual([60000, 52000, 48000, 44000, 40000, 36000, 32000, 32000, 28000, 28000]);
    expect(parts.reduce((x, y) => x + y, 0)).toBe(400_000);
  });
});

describe("an extended contest", () => {
  const extend = (v: string) => { process.env.CONTEST_EXTRA_DAYS = v; };
  const reset = () => { process.env.CONTEST_EXTRA_DAYS = ""; };
  it("runs the extra days and ends later", () => {
    extend("2026-11-30:7");
    try {
      expect(contestWindow("2026-12-14", A)).toMatchObject({ index: 0, start: "2026-11-30", end: "2026-12-20", status: "live" });
      expect(contestWindow("2026-12-20", A).dates).toHaveLength(21);
      expect(contestWindow("2026-12-21", A)).toMatchObject({ index: 1, status: "upcoming" });
      expect(contestWindow("2026-12-01", A).endsAt).toBe("2026-12-21T00:00:00.000Z");
    } finally { reset(); }
  });
  it("is not over, and not ready to pay, until the extended last day has passed", () => {
    extend("2026-11-30:7");
    try {
      expect(lastEndedWindow("2026-12-14", A)).toBeNull();
      expect(lastEndedWindow("2026-12-20", A)).toBeNull();
      expect(lastEndedWindow("2026-12-21", A)).toMatchObject({ start: "2026-11-30", end: "2026-12-20" });
      expect(windowStarting("2026-11-30", "2026-12-14", A)).toMatchObject({ status: "live" });
    } finally { reset(); }
  });
  it("pushes the earliest next start out by the extra days", () => {
    extend("2026-11-30:7");
    try { expect(contestStarts("2026-11-30,2026-12-14,2026-12-21")).toEqual(["2026-11-30", "2026-12-21"]); } finally { reset(); }
  });
  it("ignores nonsense and leaves other contests at 14 days", () => {
    extend("soon,2026-11-30:x,2027-01-11:0,2026-12-01:-3,2027-02-01:99");
    try { expect(contestWindow("2026-12-10", A).end).toBe("2026-12-13"); } finally { reset(); }
  });
});
