import { db } from "./db";
import type { Usage } from "./chatAi";

/** Claude Haiku 5.5, per million tokens, for prompts up to 100K (the chat never gets near that). Change here if the price changes. */
export const PRICE_USD_PER_MTOK = { input: 0.1, output: 0.5 } as const;

export const costUsd = (inputTokens: number, outputTokens: number) =>
  (inputTokens * PRICE_USD_PER_MTOK.input + outputTokens * PRICE_USD_PER_MTOK.output) / 1_000_000;

/** Notes what one reply cost. Best effort: it never throws, so a missing table or a database blip cannot affect the message or the credit. */
export async function recordUsage(messageId: string, root: string, u: Usage) {
  try {
    await db.chatUsage.create({ data: { messageId, root: root.toLowerCase(), model: u.model, inputTokens: u.inputTokens, outputTokens: u.outputTokens } });
  } catch (e) {
    console.error("chat: usage not recorded", e instanceof Error ? e.message : e);
  }
}
