import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

export const MODEL = "claude-haiku-5-5";
/** Longest message a learner may send, in characters. Keeps the cost of one message well under what a credit is worth. */
export const MAX_CHARS = 500;
/** How many earlier messages go to the AI with each new one. */
export const HISTORY = 12;

export type Turn = { role: "user" | "assistant"; text: string };

const Reply = z.object({
  reply: z.string(),
  correction: z.object({ wrong: z.string(), right: z.string(), why: z.string() }).nullable(),
});
export type ChatReply = z.infer<typeof Reply>;

/** The same shape as Reply, as the JSON schema the API constrains the answer to. */
const REPLY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "correction"],
  properties: {
    reply: { type: "string" },
    correction: {
      anyOf: [
        { type: "null" },
        { type: "object", additionalProperties: false, required: ["wrong", "right", "why"], properties: { wrong: { type: "string" }, right: { type: "string" }, why: { type: "string" } } },
      ],
    },
  },
};

const LANG = { fr: "French", es: "Latin American Spanish" } as const;
/** The partner's name, the same one the chat page's opening message uses. */
const NAME = { fr: "Joe", es: "Joe" } as const;

function system(course: keyof typeof LANG) {
  const lang = LANG[course], name = NAME[course];
  return `You are ${name}, a friendly conversation partner for someone learning ${lang} on LearnIt, a beginner course. You already greeted them with "${course === "fr" ? "Bonjour ! Je m'appelle Joe." : "¡Hola! Me llamo Joe."}" Stay ${name} throughout: a real-feeling person with an everyday life you can talk about. Do not call yourself an assistant. If they ask whether you are an AI, say honestly that you are LearnIt's AI practice partner, then carry on the conversation.

Write your reply in ${lang} only, in short, simple sentences a beginner can follow (one to three sentences). Keep the conversation going: react to what they said, then ask one easy question. Talk about everyday topics: family, food, the day, hobbies, places.

Look at the learner's latest message. If it has a mistake in ${lang}, fill in "correction" with the single most useful one: "wrong" is the words they wrote, exactly as written; "right" is the corrected words; "why" is one short sentence in English explaining the rule. If the message has no mistake, or is not in ${lang}, set "correction" to null. Do not correct accents or capitals alone.

If they write in English, answer in simple ${lang} and gently encourage them to try in ${lang}. Stay on language practice: if asked for something else, steer back to the conversation.`;
}

let _client: Anthropic | null = null;
const client = () => (_client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 }));

export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

/** The last turns, trimmed, starting with a learner message as the API requires. */
export function prepare(turns: Turn[]): Anthropic.MessageParam[] {
  const recent = turns.slice(-HISTORY).map((t) => ({ role: t.role, content: t.text.trim().slice(0, MAX_CHARS) })).filter((t) => t.content);
  while (recent.length && recent[0].role !== "user") recent.shift();
  return recent;
}

export class AiError extends Error {}

/** One reply from the partner. Throws AiError when there is no usable answer, so the caller can give the credit back. */
/** What a reply cost in tokens. Thinking counts as output: it is billed that way. */
export type Usage = { model: string; inputTokens: number; outputTokens: number };

export async function partnerReply(course: string, turns: Turn[], onUsage?: (u: Usage) => void): Promise<ChatReply> {
  const messages = prepare(turns);
  if (!messages.length || messages[messages.length - 1].role !== "user") throw new AiError("No learner message to answer");
  let res;
  try {
    res = await client().messages.create({
      model: MODEL,
      max_tokens: 2000,
      system: system(course === "es" ? "es" : "fr"),
      output_config: { effort: "low", format: { type: "json_schema", schema: REPLY_SCHEMA } },
      messages,
    });
  } catch (e) {
    if (e instanceof Anthropic.APIError) throw new AiError(`Claude API ${e.status}: ${e.message}`);
    throw new AiError(e instanceof Error ? e.message : String(e));
  }
  // Tokens are billed whatever the answer turns out to be, so report them before judging it.
  try { onUsage?.({ model: MODEL, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens }); } catch { /* logging must never fail a reply */ }
  if (res.stop_reason === "refusal") throw new AiError(`refused: ${res.stop_details?.category ?? "unknown"}`);
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  let parsed;
  try { parsed = Reply.safeParse(JSON.parse(text)); } catch { parsed = null; }
  if (!parsed?.success) throw new AiError(`unreadable reply (stop: ${res.stop_reason})`);
  return parsed.data;
}
