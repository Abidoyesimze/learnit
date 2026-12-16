/** One mistake the AI spotted in a learner's message. */
export type Correction = { wrong: string; right: string; why: string };

export type ChatMessage = {
  id: string; role: "user" | "assistant"; text: string; correction?: Correction | null;
  /** The partner's reply in English, for the Meaning toggle. */
  meaning?: string;
  /** Spoken rather than typed. */
  voice?: boolean;
};

/** What GET /api/chat/credits returns. `packs` is null while buying is not open; `enabled` is false until the AI is connected. */
export type Credits = {
  enabled: boolean;
  /** Talking, paid by the minute: how many replies a minute covers, and the minute running now (null if none). */
  talk: { repliesPerMinute: number; minute: TalkMinute | null };
  balance: number;
  cost: { text: number; minute: number };
  maxChars: number;
  trial: number;
  packs: { id: number; credits: number; priceG: string }[] | null;
  treasury: `0x${string}` | null;
  token: `0x${string}`;
};

/** A talking minute: how long it has left in ms (counted by the server, so a wrong phone clock does not matter) and how many replies it still covers. */
export type TalkMinute = { msLeft: number; left: number };

/** What POST /api/chat returns. `minute` comes back for a message sent from the Talk screen. */
export type ChatReply = { reply: string; meaning: string; correction: Correction | null; balance: number; minute?: TalkMinute };
