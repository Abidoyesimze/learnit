/** One mistake the AI spotted in a learner's message. */
export type Correction = { wrong: string; right: string; why: string };

export type ChatMessage = { id: string; role: "user" | "assistant"; text: string; correction?: Correction | null };

/** What GET /api/chat/credits returns. `packs` is null while buying is not open; `enabled` is false until the AI is connected. */
export type Credits = {
  enabled: boolean;
  balance: number;
  cost: { text: number };
  maxChars: number;
  trial: number;
  packs: { id: number; credits: number; priceG: string }[] | null;
  treasury: `0x${string}` | null;
  token: `0x${string}`;
};

/** What POST /api/chat returns. */
export type ChatReply = { reply: string; correction: Correction | null; balance: number };
