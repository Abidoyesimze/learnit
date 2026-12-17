import { db } from "./db";
import type { ChatReply } from "./chatAi";

/** How long saved messages are kept. Old ones are deleted as the person chats, so no scheduled job is needed. */
export const KEEP_DAYS = 30;
/** The most messages sent back when the chat page opens. */
export const HISTORY_LIMIT = 40;

export const keepFrom = (now = Date.now()) => new Date(now - KEEP_DAYS * 86_400_000);

export type SavedMessage = {
  id: string; role: "user" | "assistant"; text: string; meaning?: string;
  correction?: { wrong: string; right: string; why: string } | null; voice?: boolean;
};

/** Saves one finished exchange: the learner's message and Joe's reply. Best effort: a caller must never let a failure here lose a reply that was paid for. */
export async function saveExchange(userId: string, lang: "fr" | "es", userText: string, spoken: boolean, reply: ChatReply, now = Date.now()) {
  const conv = await db.chatConversation.upsert({ where: { userId_lang: { userId, lang } }, create: { userId, lang }, update: {}, select: { id: true } });
  const at = new Date(now);
  await db.$transaction([
    db.chatMessage.create({ data: { conversationId: conv.id, userId, role: "user", text: userText, spoken, createdAt: at, ...(reply.correction ? { correction: reply.correction } : {}) } }),
    // One millisecond later, so the reply always sorts after the message it answers.
    db.chatMessage.create({ data: { conversationId: conv.id, userId, role: "assistant", text: reply.reply, meaning: reply.meaning, spoken, createdAt: new Date(now + 1) } }),
    db.chatConversation.update({ where: { id: conv.id }, data: { updatedAt: at } }),
    db.chatMessage.deleteMany({ where: { userId, createdAt: { lt: keepFrom(now) } } }),
  ]);
}

/** The last messages of this person's chat in one language, oldest first. */
export async function loadHistory(userId: string, lang: "fr" | "es", now = Date.now()): Promise<SavedMessage[]> {
  const rows = await db.chatMessage.findMany({
    where: { userId, conversation: { lang }, createdAt: { gte: keepFrom(now) } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: HISTORY_LIMIT,
    select: { id: true, role: true, text: true, meaning: true, correction: true, spoken: true },
  });
  return rows.reverse().map((r) => ({
    id: r.id, role: r.role === "assistant" ? "assistant" : "user", text: r.text,
    ...(r.meaning ? { meaning: r.meaning } : {}),
    ...(r.correction ? { correction: r.correction as { wrong: string; right: string; why: string } } : {}),
    ...(r.spoken ? { voice: true } : {}),
  }));
}

/** Deletes this person's saved chat in one language (the "New chat" button), or in every language. */
export async function clearHistory(userId: string, lang?: "fr" | "es") {
  const r = await db.chatConversation.deleteMany({ where: { userId, ...(lang ? { lang } : {}) } });
  return r.count;
}

