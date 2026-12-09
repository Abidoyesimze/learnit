import { describe, it, expect, vi, beforeEach } from "vitest";

const create = vi.fn();
vi.mock("../src/db", () => ({ db: { chatUsage: { create: (...a: unknown[]) => create(...a) } } }));
import { costUsd, recordUsage } from "../src/chatUsage";

beforeEach(() => create.mockReset());

describe("costUsd", () => {
  it("prices input and output tokens separately, per million", () => {
    expect(costUsd(1_000_000, 0)).toBeCloseTo(0.1, 10);
    expect(costUsd(0, 1_000_000)).toBeCloseTo(0.5, 10);
    expect(costUsd(2_500, 400)).toBeCloseTo(0.00045, 8);
  });
  it("is zero for no tokens", () => expect(costUsd(0, 0)).toBe(0));
});

describe("recordUsage", () => {
  it("stores the tokens against the message, with the identity lower-cased", async () => {
    create.mockResolvedValue({});
    await recordUsage("m1", "0xABC", { model: "claude-haiku-5-5", inputTokens: 100, outputTokens: 20 });
    expect(create).toHaveBeenCalledWith({ data: { messageId: "m1", root: "0xabc", model: "claude-haiku-5-5", inputTokens: 100, outputTokens: 20 } });
  });
  it("never throws, so a missing table cannot fail a chat message", async () => {
    create.mockRejectedValue(new Error('relation "chat_usage" does not exist'));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(recordUsage("m2", "0xabc", { model: "m", inputTokens: 1, outputTokens: 1 })).resolves.toBeUndefined();
    err.mockRestore();
  });
});
