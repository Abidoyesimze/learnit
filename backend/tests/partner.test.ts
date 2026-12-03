import { describe, it, expect } from "vitest";
import { SERIES_DAYS, buildPartnerStats, dayKeys, parseAgents, type PartnerInput } from "../src/partner";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const day = (n: number) => new Date(NOW - n * 86_400_000);
const user = (id: string, joinedDaysAgo: number, verified = true) => ({ id, username: id, verifiedUntil: verified ? new Date(NOW + 86_400_000) : null, createdAt: day(joinedDaysAgo) });

function input(over: Partial<PartnerInput> = {}): PartnerInput {
  return {
    agents: [{ id: "a1", username: "agent_one" }, { id: "a2", username: "agent_two" }],
    referrals: [], users: [], claimed: new Set(), passed: new Map(), lastAttempt: new Map(), recent: [], voted: new Set(), ...over,
  };
}

describe("parseAgents", () => {
  it("lowercases, trims, drops blanks, @ signs and repeats", () => {
    expect(parseAgents(" Agent_One, @agent_two ,,agent_one ")).toEqual(["agent_one", "agent_two"]);
    expect(parseAgents(undefined)).toEqual([]);
    expect(parseAgents("")).toEqual([]);
  });
});

describe("buildPartnerStats", () => {
  it("starts at zero before anyone has signed up", () => {
    const s = buildPartnerStats(input(), NOW);
    expect(s).toMatchObject({ brought: 0, fullyDone: 0, since: null, day: 1 });
    expect(s.funnel).toEqual({ signedUp: 0, verified: 0, claimed: 0, lesson: 0, voted: 0 });
    expect(s.stages).toEqual([0, 0, 0, 0, 0]);
    expect(s.broughtWeek).toBe(0);
    expect(s.engagement.cameBackPct).toBeNull();
    expect(s.agents.map((a) => a.username)).toEqual(["agent_one", "agent_two"]);
  });

  it("counts someone fully done only when all four steps are done", () => {
    const s = buildPartnerStats(input({
      referrals: [{ userId: "u1", referrerId: "a1", createdAt: day(5) }, { userId: "u2", referrerId: "a1", createdAt: day(4) }, { userId: "u3", referrerId: "a2", createdAt: day(3) }],
      users: [user("u1", 5), user("u2", 4), user("u3", 3, false)],
      claimed: new Set(["u1", "u2"]), passed: new Map([["u1", 2], ["u2", 1]]), voted: new Set(["u1", "u3"]),
    }), NOW);
    expect(s.brought).toBe(3);
    expect(s.fullyDone).toBe(1);
    expect(s.funnel).toEqual({ signedUp: 3, verified: 2, claimed: 2, lesson: 2, voted: 2 });
    expect(s.agents).toEqual([{ username: "agent_one", brought: 2, fullyDone: 1 }, { username: "agent_two", brought: 1, fullyDone: 0 }]);
    expect(s.day).toBe(6);
    // u1 all four, u2 verified+claimed+lesson, u3 voted only: steps need not come in order, so stages count steps done
    expect(s.stages).toEqual([0, 1, 0, 1, 1]);
    expect(s.broughtWeek).toBe(3);
    expect(s.people.map((p) => [p.username, p.agent, p.joined])).toEqual([["u3", "agent_two", day(3).toISOString()], ["u2", "agent_one", day(4).toISOString()], ["u1", "agent_one", day(5).toISOString()]]);
  });

  it("counts only the last 7 days as this week's sign-ups", () => {
    const s = buildPartnerStats(input({
      referrals: [{ userId: "u1", referrerId: "a1", createdAt: day(2) }, { userId: "u2", referrerId: "a1", createdAt: day(9) }],
      users: [user("u1", 2), user("u2", 9)],
    }), NOW);
    expect(s.broughtWeek).toBe(1);
    expect(s.stages.reduce((a, b) => a + b, 0)).toBe(s.brought);
  });

  it("treats a UBI claim as proof of verification even when verifiedUntil is missing", () => {
    const s = buildPartnerStats(input({ referrals: [{ userId: "u1", referrerId: "a1", createdAt: day(1) }], users: [user("u1", 1, false)], claimed: new Set(["u1"]) }), NOW);
    expect(s.funnel.verified).toBe(1);
  });

  it("ignores people referred by someone who is not an agent, and counts a person once", () => {
    const s = buildPartnerStats(input({
      referrals: [{ userId: "u1", referrerId: "stranger", createdAt: day(2) }, { userId: "u2", referrerId: "a1", createdAt: day(2) }, { userId: "u2", referrerId: "a2", createdAt: day(1) }],
      users: [user("u1", 2), user("u2", 2)],
    }), NOW);
    expect(s.brought).toBe(1);
    expect(s.agents.find((a) => a.username === "agent_one")!.brought).toBe(1);
    expect(s.agents.find((a) => a.username === "agent_two")!.brought).toBe(0);
  });

  it("compares this week with the week before, and caps a long lesson", () => {
    const s = buildPartnerStats(input({
      referrals: [{ userId: "u1", referrerId: "a1", createdAt: day(12) }, { userId: "u2", referrerId: "a1", createdAt: day(12) }],
      users: [user("u1", 12), user("u2", 12)],
      recent: [
        { userId: "u1", createdAt: day(1), durationS: 600 }, { userId: "u2", createdAt: day(2), durationS: 99_999 },
        { userId: "u1", createdAt: day(9), durationS: 1800 },
        { userId: "stranger", createdAt: day(1), durationS: 600 },
      ],
    }), NOW);
    expect(s.engagement.activeWeek).toBe(2);
    expect(s.engagement.activePrevWeek).toBe(1);
    expect(s.engagement.hoursWeek).toBe(0.7); // 600 s + the 1800 s cap = 2400 s
    expect(s.engagement.hoursPrevWeek).toBe(0.5);
  });

  it("measures coming back only among people who joined at least a week ago", () => {
    const s = buildPartnerStats(input({
      referrals: [{ userId: "old1", referrerId: "a1", createdAt: day(20) }, { userId: "old2", referrerId: "a1", createdAt: day(20) }, { userId: "new", referrerId: "a1", createdAt: day(2) }],
      users: [user("old1", 20), user("old2", 20), user("new", 2)],
      lastAttempt: new Map([["old1", day(5)], ["old2", day(19)], ["new", day(1)]]),
    }), NOW);
    expect(s.engagement.cameBackPct).toBe(50);
  });

  it("lists people newest first by username only, and leaves out those without one", () => {
    const s = buildPartnerStats(input({
      referrals: [{ userId: "u1", referrerId: "a1", createdAt: day(5) }, { userId: "u2", referrerId: "a1", createdAt: day(2) }, { userId: "u3", referrerId: "a1", createdAt: day(1) }],
      users: [user("u1", 5), user("u2", 2), { ...user("u3", 1), username: null }],
      lastAttempt: new Map([["u2", day(1)]]),
    }), NOW);
    expect(s.brought).toBe(3);
    expect(s.people.map((p) => p.username)).toEqual(["u2", "u1"]);
    // Public page: these fields and nothing else. Never a wallet, an email or a flag.
    expect(Object.keys(s.people[0]).sort()).toEqual(["agent", "claimed", "joined", "lastActive", "lesson", "username", "verified", "voted"]);
    expect(s.people[0].lastActive).toBe(day(1).toISOString());
    expect(s.people[1].lastActive).toBeNull();
  });
});

describe("daily signups", () => {
  it("lists the last 30 UTC days, oldest first, ending today", () => {
    const k = dayKeys(NOW);
    expect(k).toHaveLength(SERIES_DAYS);
    expect(k[0]).toBe("2026-11-11");
    expect(k.at(-1)).toBe("2026-12-10");
  });
  it("counts each person once, on the day they signed up, with zeros between", () => {
    const s = buildPartnerStats(input({
      referrals: [
        { userId: "u1", referrerId: "a1", createdAt: day(5) }, { userId: "u2", referrerId: "a2", createdAt: day(5) },
        { userId: "u3", referrerId: "a1", createdAt: day(0) }, { userId: "u3", referrerId: "a2", createdAt: day(9) }, // credited to the first agent only, on the first day
      ],
      users: [user("u1", 5), user("u2", 5), user("u3", 0)],
    }), NOW);
    const by = Object.fromEntries(s.daily.map((d) => [d.date, d.signups]));
    expect(by["2026-12-05"]).toBe(2);
    expect(by["2026-12-10"]).toBe(1);
    expect(by["2026-12-01"]).toBe(0);
    expect(s.daily.reduce((t, d) => t + d.signups, 0)).toBe(s.brought);
  });
  it("leaves out signups older than the window and everyone who is not an agent's", () => {
    const s = buildPartnerStats(input({
      referrals: [{ userId: "u1", referrerId: "a1", createdAt: day(40) }, { userId: "u2", referrerId: "someone-else", createdAt: day(1) }],
      users: [user("u1", 40), user("u2", 1)],
    }), NOW);
    expect(s.daily.reduce((t, d) => t + d.signups, 0)).toBe(0);
    expect(s.brought).toBe(1);
  });
});
