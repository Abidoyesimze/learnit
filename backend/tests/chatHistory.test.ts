import { describe, expect, it } from "vitest";
import { HISTORY_LIMIT, KEEP_DAYS, keepFrom } from "../src/chatHistory";

describe("chat history retention", () => {
  it("keeps 30 days and no more than 40 messages on screen", () => {
    expect(KEEP_DAYS).toBe(30);
    expect(HISTORY_LIMIT).toBe(40);
  });
  it("works out the cut-off from now", () => {
    const now = Date.parse("2026-12-17T12:00:00Z");
    expect(keepFrom(now).toISOString()).toBe("2026-11-17T12:00:00.000Z");
  });
});
