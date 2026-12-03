import { describe, it, expect, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({ user: { id: "u1", email: "ada@x.co", username: "ada_o" } as Record<string, unknown>, agents: [] as Record<string, unknown>[], updated: [] as unknown[], linkError: null as unknown }));
vi.mock("../src/auth", () => ({ requireUser: async () => state.user, authFail: (e: unknown) => Response.json({ error: String(e) }, { status: 401 }) }));
vi.mock("../src/db", () => ({
  db: {
    partnerAgent: {
      findFirst: async ({ where }: { where: { active: boolean; OR: { userId: string | null; email?: string }[] } }) =>
        state.agents.find((a) => a.active === where.active && where.OR.some((o) => (o.email ? a.userId === null && a.email === o.email : a.userId === o.userId))) ?? null,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        if (state.linkError) throw state.linkError;
        const a = state.agents.find((x) => x.id === where.id)!; Object.assign(a, data); state.updated.push(data); return a;
      },
    },
  },
}));
vi.stubEnv("PARTNER_LEAD_EMAILS", "head@blocstreet.xyz");

import { PartnerAuthError, requireAgent, requireLead, requirePartner } from "../src/partnerAuth";
const req = new Request("http://x/api/partners/blocstreet");
const agent = (o: Record<string, unknown> = {}) => ({ id: "a1", email: "ada@x.co", userId: null, active: true, name: "Ada", ...o });

beforeEach(() => { state.user = { id: "u1", email: "ada@x.co", username: "ada_o" }; state.agents = []; state.updated = []; state.linkError = null; });

describe("requirePartner", () => {
  it("makes the lead from the email list, ignoring case", async () => {
    state.user = { id: "u9", email: "Head@Blocstreet.xyz" };
    const s = await requirePartner(req);
    expect(s.role).toBe("lead");
  });
  it("lets an added agent in by email and links them on the first sign-in", async () => {
    state.agents = [agent()];
    const s = await requirePartner(req);
    expect(s.role).toBe("agent");
    expect(state.updated).toEqual([{ userId: "u1" }]);
  });
  it("knows a linked agent by their user even if their email changed", async () => {
    state.user = { id: "u1", email: "new@x.co" };
    state.agents = [agent({ userId: "u1" })];
    expect((await requirePartner(req)).role).toBe("agent");
    expect(state.updated).toEqual([]);
  });
  it("refuses someone who is not on the team", async () => {
    state.agents = [agent({ email: "other@x.co" })];
    await expect(requirePartner(req)).rejects.toBeInstanceOf(PartnerAuthError);
  });
  it("refuses a removed agent", async () => {
    state.agents = [agent({ active: false })];
    await expect(requirePartner(req)).rejects.toBeInstanceOf(PartnerAuthError);
  });
  it("does not let a second account with the same email take over a linked agent", async () => {
    state.user = { id: "u2", email: "ada@x.co" };
    state.agents = [agent({ userId: "u1" })];
    await expect(requirePartner(req)).rejects.toBeInstanceOf(PartnerAuthError);
  });
  it("refuses a sign-in with no email that is not a linked agent", async () => {
    state.user = { id: "u3", email: null };
    state.agents = [agent()];
    await expect(requirePartner(req)).rejects.toBeInstanceOf(PartnerAuthError);
  });
  it("refuses when the link is lost to a race", async () => {
    state.agents = [agent()];
    state.linkError = { code: "P2002" };
    await expect(requirePartner(req)).rejects.toBeInstanceOf(PartnerAuthError);
  });
});

describe("role guards", () => {
  it("keeps agent actions away from the lead and lead actions away from agents", async () => {
    state.user = { id: "u9", email: "head@blocstreet.xyz" };
    const lead = await requirePartner(req);
    expect(() => requireLead(lead)).not.toThrow();
    expect(() => requireAgent(lead)).toThrow(PartnerAuthError);
    state.user = { id: "u1", email: "ada@x.co" }; state.agents = [agent()];
    const a = await requirePartner(req);
    expect(() => requireAgent(a)).not.toThrow();
    expect(() => requireLead(a)).toThrow(PartnerAuthError);
  });
});
