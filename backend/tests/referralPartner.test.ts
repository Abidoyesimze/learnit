import { describe, it, expect, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({
  agents: [] as { id: string; code: string; active: boolean; userId: string | null }[],
  users: [] as { id: string; username: string }[],
  created: [] as Record<string, unknown>[],
  dup: false,
}));
vi.mock("../src/db", () => ({
  db: {
    partnerAgent: { findFirst: async ({ where }: { where: { code: string; active: boolean } }) => state.agents.find((a) => a.code === where.code && a.active === where.active) ?? null },
    user: { findUnique: async ({ where }: { where: { username: string } }) => state.users.find((u) => u.username === where.username) ?? null },
    referral: { create: async ({ data }: { data: Record<string, unknown> }) => { if (state.dup) throw Object.assign(new Error("dup"), { code: "P2002" }); state.created.push(data); return data; } },
  },
}));

import { attachReferral } from "../src/referrals";
const newUser = (id = "u9", ageMs = 1000) => ({ id, createdAt: new Date(Date.now() - ageMs) }) as never;

beforeEach(() => { state.agents = [{ id: "ag1", code: "ada", active: true, userId: null }]; state.users = [{ id: "u1", username: "tunde" }]; state.created = []; state.dup = false; });

describe("attachReferral with a code nobody has", () => {
  it("says so and records nothing, even with a community tag, so it can be corrected and sent again", async () => {
    expect(await attachReferral(newUser(), "nobody", "blocstreet")).toEqual({ attached: false, reason: "unknown code" });
    expect(await attachReferral(newUser(), "x!", undefined)).toEqual({ attached: false, reason: "unknown code" });
    expect(state.created).toEqual([]);
  });
  it("still records a community tag when no code was typed", async () => {
    expect(await attachReferral(newUser(), "", "blocstreet")).toEqual({ attached: true });
  });
});

describe("attachReferral with a partner agent's code", () => {
  it("credits the agent record, with no user and no LearnIt account for the agent", async () => {
    expect(await attachReferral(newUser(), "ada", "blocstreet")).toEqual({ attached: true });
    expect(state.created).toEqual([{ userId: "u9", referrerId: null, partnerAgentId: "ag1", source: "blocstreet" }]);
  });
  it("accepts the code in any case", async () => {
    await attachReferral(newUser(), " ADA ", undefined);
    expect(state.created[0]).toMatchObject({ partnerAgentId: "ag1", referrerId: null });
  });
  it("still credits a user when the code is a username", async () => {
    await attachReferral(newUser(), "tunde", undefined);
    expect(state.created).toEqual([{ userId: "u9", referrerId: "u1", partnerAgentId: null, source: null }]);
  });
  it("prefers the agent if a code and a username are somehow the same", async () => {
    state.users.push({ id: "u2", username: "ada" });
    await attachReferral(newUser(), "ada", undefined);
    expect(state.created[0]).toMatchObject({ partnerAgentId: "ag1", referrerId: null });
  });
  it("ignores a removed agent's code", async () => {
    state.agents[0].active = false;
    expect(await attachReferral(newUser(), "ada", undefined)).toEqual({ attached: false, reason: "unknown code" });
    expect(state.created).toEqual([]);
  });
  it("does not credit an agent for signing up with their own code", async () => {
    state.agents[0].userId = "u9";
    expect(await attachReferral(newUser("u9"), "ada", undefined)).toEqual({ attached: false, reason: "nothing to record" });
  });
  it("only counts a new account, and only once", async () => {
    expect(await attachReferral(newUser("u9", 3 * 86_400_000), "ada", undefined)).toEqual({ attached: false, reason: "account is not new" });
    state.dup = true;
    expect(await attachReferral(newUser(), "ada", undefined)).toEqual({ attached: false, reason: "already recorded" });
  });
});
