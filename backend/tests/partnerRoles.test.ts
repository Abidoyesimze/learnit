import { describe, it, expect } from "vitest";
import { buildBoard, cleanEmail, cleanName, isLead, leadEmails, mergeSeries, sortBoard, validateLog } from "../src/partnerRoles";

describe("lead emails", () => {
  it("reads a comma or space separated list, lowercased, ignoring junk and repeats", () => {
    expect(leadEmails(" Head@Blocstreet.xyz, nope  head@blocstreet.xyz\nsecond@x.co ")).toEqual(["head@blocstreet.xyz", "second@x.co"]);
  });
  it("lets nobody in when the list is empty or unset", () => {
    expect(isLead("a@b.co", leadEmails(undefined))).toBe(false);
    expect(isLead("a@b.co", [])).toBe(false);
  });
  it("matches ignoring case and spaces, and refuses a missing email", () => {
    expect(isLead(" HEAD@blocstreet.xyz ", ["head@blocstreet.xyz"])).toBe(true);
    expect(isLead(null, ["head@blocstreet.xyz"])).toBe(false);
    expect(isLead("other@blocstreet.xyz", ["head@blocstreet.xyz"])).toBe(false);
  });
});

describe("cleaning input", () => {
  it("normalises an email and refuses a bad one", () => {
    expect(cleanEmail("  Ada@Example.COM ")).toBe("ada@example.com");
    expect(cleanEmail("ada@")).toBeNull();
    expect(cleanEmail(42)).toBeNull();
  });
  it("tidies a name and refuses an empty or long one", () => {
    expect(cleanName("  Ada   Obi ")).toBe("Ada Obi");
    expect(cleanName("   ")).toBeNull();
    expect(cleanName("x".repeat(61))).toBeNull();
  });
});

describe("validateLog", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  it("takes a talk count for a day", () => {
    expect(validateLog({ kind: "talk", count: 4, day: "2026-12-02" }, now)).toEqual({ ok: true, value: { kind: "talk", count: 4, day: "2026-12-02" } });
  });
  it("defaults to today and refuses a zero, fractional or huge count", () => {
    expect(validateLog({ kind: "talk", count: 2 }, now)).toEqual({ ok: true, value: { kind: "talk", count: 2, day: "2026-12-03" } });
    for (const count of [0, 1.5, 501, "x"]) expect(validateLog({ kind: "talk", count }, now).ok).toBe(false);
  });
  it("takes a trimmed note and refuses an empty or very long one", () => {
    expect(validateLog({ kind: "note", text: "  Traders asked about offline  " }, now)).toEqual({ ok: true, value: { kind: "note", text: "Traders asked about offline", day: "2026-12-03" } });
    expect(validateLog({ kind: "note", text: "   " }, now).ok).toBe(false);
    expect(validateLog({ kind: "note", text: "x".repeat(1001) }, now).ok).toBe(false);
  });
  it("refuses a day that has not happened yet, but allows today anywhere on earth", () => {
    expect(validateLog({ kind: "talk", count: 1, day: "2026-12-05" }, now).ok).toBe(false);
    expect(validateLog({ kind: "talk", count: 1, day: "2026-12-04" }, now).ok).toBe(true);
  });
  it("refuses an unknown kind and a missing body", () => {
    expect(validateLog({ kind: "other" }, now).ok).toBe(false);
    expect(validateLog(undefined, now).ok).toBe(false);
  });
});

describe("board", () => {
  const agents = [
    { id: "a1", name: "Ada", email: "ada@x.co", active: true, userId: "u1" },
    { id: "a2", name: "Bayo", email: "bayo@x.co", active: true, userId: null },
    { id: "a3", name: "Chi", email: "chi@x.co", active: false, userId: "u3" },
    { id: "a4", name: "Dede", email: "dede@x.co", active: true, userId: "u4" },
  ];
  const names = new Map<string, string | null>([["u1", "ada_o"], ["u3", "chi"], ["u4", null]]);
  const signups = new Map([["u1", { brought: 5, fullyDone: 2 }], ["u3", { brought: 9, fullyDone: 9 }]]);
  const totals = new Map([
    ["a1", { talks: 7, lastLogAt: new Date("2026-12-03T10:00:00Z") }],
    ["a2", { talks: 1, lastLogAt: new Date("2026-12-02T09:00:00Z") }],
  ]);
  const board = buildBoard(agents, names, signups, totals);
  const by = (id: string) => board.find((b) => b.id === id)!;

  it("shows each agent's status", () => {
    expect([by("a1").status, by("a2").status, by("a3").status, by("a4").status]).toEqual(["active", "invited", "removed", "no-code"]);
  });
  it("shows the code only once they have signed in and picked a username", () => {
    expect([by("a1").code, by("a2").code, by("a4").code]).toEqual(["ada_o", null, null]);
  });
  it("carries each agent's talk total and latest log, and zero for an agent who has logged nothing", () => {
    expect(by("a1").talks).toBe(7);
    expect(by("a1").lastLogAt).toBe("2026-12-03T10:00:00.000Z");
    expect(by("a4").lastLogAt).toBeNull();
  });
  it("carries the signup numbers over from the linked user", () => {
    expect([by("a1").brought, by("a1").fullyDone, by("a2").brought]).toEqual([5, 2, 0]);
  });
  it("sorts by a number high to low, and by name A to Z, with a stable tie order", () => {
    expect(sortBoard(board, "brought").map((r) => r.id)).toEqual(["a3", "a1", "a2", "a4"]);
    expect(sortBoard(board, "name").map((r) => r.id)).toEqual(["a1", "a2", "a3", "a4"]);
    expect(sortBoard(board, "talks").map((r) => r.id)).toEqual(["a1", "a2", "a3", "a4"]);
    expect(sortBoard(board, "talks", "asc").map((r) => r.id)).toEqual(["a3", "a4", "a2", "a1"]);
    expect(sortBoard(board, "lastLogAt").map((r) => r.id)).toEqual(["a1", "a2", "a3", "a4"]);
  });
});

describe("mergeSeries", () => {
  it("puts talks on the same days as signups, with zero where nothing was logged", () => {
    const days = [{ date: "2026-12-01", signups: 2 }, { date: "2026-12-02", signups: 0 }, { date: "2026-12-03", signups: 5 }];
    expect(mergeSeries(days, new Map([["2026-12-02", 4], ["2026-11-01", 9]]))).toEqual([
      { date: "2026-12-01", signups: 2, talks: 0 }, { date: "2026-12-02", signups: 0, talks: 4 }, { date: "2026-12-03", signups: 5, talks: 0 },
    ]);
  });
});
