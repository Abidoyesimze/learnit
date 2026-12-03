import { describe, it, expect, vi, beforeEach } from "vitest";

const s = vi.hoisted(() => ({ riskThrows: false, pushThrows: false, atRisk: [] as unknown[] }));
vi.stubEnv("CRON_SECRET", "s3cret");
vi.mock("../src/db", () => ({
  db: {
    pushSubscription: { findMany: async () => { if (s.pushThrows) throw new Error("db down"); return []; } },
    streakDay: { findMany: async () => [] },
    user: { update: async () => ({}) },
  },
}));
vi.mock("../src/push", () => ({ configurePush: () => true, isDue: () => ({ due: false, today: "2026-12-03" }), reminderFor: () => ({}), send: async () => ({}) }));
vi.mock("../src/email", () => ({ configureEmail: () => true, sendEmail: async () => ({}) }));
vi.mock("../src/stakeRisk", () => ({
  findAtRisk: async () => { if (s.riskThrows) throw new Error("Too many subrequests by single Worker invocation.\nmore detail"); return s.atRisk; },
  riskEmail: () => ({ subject: "s", html: "h" }),
}));
vi.mock("../src/streak", () => ({ streakCount: () => 0 }));

import { GET } from "../src/handlers/cronReminders";
const call = (token = "s3cret") => GET(new Request("http://x/api/cron/reminders", { headers: { authorization: `Bearer ${token}` } }));
beforeEach(() => { s.riskThrows = false; s.pushThrows = false; s.atRisk = []; });

describe("the reminders endpoint", () => {
  it("refuses a wrong or missing secret", async () => {
    expect((await call("nope")).status).toBe(401);
    expect((await GET(new Request("http://x/"))).status).toBe(401);
  });
  it("answers 200 with both results when everything works", async () => {
    const r = await call();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ push: { checked: 0, due: 0, sent: 0, skipped: 0, removed: 0, failed: 0 }, email: { due: 0, sent: 0, failed: 0 } });
  });
  it("keeps the push result when the email half crashes, and answers 200 with the error in the body so the run is not failed for it", async () => {
    s.riskThrows = true;
    const r = await call();
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.push).toMatchObject({ checked: 0, sent: 0 });
    expect(body.email).toEqual({ error: "Too many subrequests by single Worker invocation." });
  });
  it("still tries the email half when the push half crashes", async () => {
    s.pushThrows = true;
    const r = await call();
    expect(r.status).toBe(500);
    const body = await r.json();
    expect(body.push).toEqual({ error: "db down" });
    expect(body.email).toEqual({ due: 0, sent: 0, failed: 0 });
  });
});
