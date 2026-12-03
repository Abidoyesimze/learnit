import { describe, it, expect } from "vitest";
import { draftPost } from "../src/partnerPost";

const st = (o: Partial<{ day: number; brought: number; fullyDone: number; lesson: number }> = {}) => ({
  day: o.day ?? 12, brought: o.brought ?? 412, fullyDone: o.fullyDone ?? 23,
  funnel: { signedUp: o.brought ?? 412, verified: 300, claimed: 200, lesson: o.lesson ?? 96, voted: 30 },
});

describe("draftPost", () => {
  it("writes the day's numbers in plain sentences", () => {
    const t = draftPost(st(), { talks: 330, agents: 4 });
    expect(t).toBe("Day 12 of LearnIt × Blocstreet. 412 people signed up with our 4 agents. 96 passed a first lesson. 23 fully onboarded. 330 conversations so far.");
  });
  it("uses singular words for one", () => {
    const t = draftPost(st({ brought: 1, lesson: 1, fullyDone: 0 }), { talks: 1, agents: 1 });
    expect(t).toContain("1 person signed up with an agent.");
    expect(t).toContain("1 conversation so far.");
  });
  it("leaves out the talks line when no one has logged any", () => {
    expect(draftPost(st(), { talks: 0, agents: 4 })).not.toContain("conversation");
  });
  it("has a version for before anyone has signed up", () => {
    expect(draftPost(st({ brought: 0 }), { talks: 0, agents: 3 })).toBe("Day 12 of LearnIt × Blocstreet. 3 agents are out talking to people. First signups soon.");
  });
  it("never goes over 280 characters, even with huge numbers", () => {
    const t = draftPost(st({ day: 999, brought: 9_999_999_999, fullyDone: 9_999_999_999, lesson: 9_999_999_999 }), { talks: 9_999_999_999, agents: 9_999 });
    expect(t.length).toBeLessThanOrEqual(280);
  });
  it("does not mention rewards or money", () => {
    expect(draftPost(st(), { talks: 5, agents: 2 })).not.toMatch(/G\$|reward|\bearn|prize|\$/i);
  });
});
