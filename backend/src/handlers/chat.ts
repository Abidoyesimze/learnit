import { z } from "zod";
import { requireUser, authFail } from "../auth";
import { notVerifiedResponse } from "../verifiedGate";
import { readVerificationCached } from "../identity";
import { aiConfigured, AiError, MAX_CHARS, partnerReply } from "../chatAi";
import { recordUsage } from "../chatUsage";
import { db } from "../db";
import { saveExchange } from "../chatHistory";
import { localDate } from "../streak";
import { balanceOf, COST, NoCredits, refund, refundStale, settle, spend, talk, untalk } from "../chatCredits";

const Body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(2000) })).min(1).max(60),
  /** Sent from the Talk screen: the message was spoken (the browser turned it into text) and is paid by the minute. */
  talk: z.boolean().optional(),
});

/** One message to the AI partner: pays for it (a credit, or a talking minute), asks the AI, and gives the payment back if no answer comes. */
export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const blocked = await notVerifiedResponse(user);
    if (blocked) return blocked;
    if (!aiConfigured()) return Response.json({ error: "Chat is not open yet." }, { status: 503 });
    const root = (await readVerificationCached(user.wallet as `0x${string}`)).root;
    if (!root) return Response.json({ error: "Verify with GoodDollar to use chat." }, { status: 403 });

    const { messages, talk: spoken = false } = Body.parse(await req.json());
    const last = messages[messages.length - 1];
    if (last.role !== "user" || !last.text.trim()) return Response.json({ error: "Write a message first." }, { status: 400 });
    if (last.text.length > MAX_CHARS) return Response.json({ error: `Keep each message under ${MAX_CHARS} characters.` }, { status: 400 });

    await refundStale(root);
    const id = crypto.randomUUID();
    let charged: number = COST.text;
    let minute: { msLeft: number; left: number } | undefined;
    try {
      if (spoken) { const t = await talk(root, id); charged = t.charged; minute = { msLeft: t.msLeft, left: t.left }; }
      else await spend(root, COST.text, id);
    } catch (e) {
      if (e instanceof NoCredits) return Response.json({ error: "You are out of credits.", code: "no-credits", balance: await balanceOf(root) }, { status: 402 });
      throw e;
    }
    let spent: Promise<void> = Promise.resolve();
    try {
      const out = await partnerReply(user.course, messages, (u) => { spent = recordUsage(id, root, u); }, { spoken });
      await spent;
      // If this write fails the reply still goes out, and refundStale later returns the credit: the learner never loses out.
      if (charged) await settle(id).catch((e) => console.error("chat: settle failed", e));
      // A chat message keeps the streak going, the same as a lesson does.
      await db.streakDay.createMany({ data: [{ userId: user.id, date: localDate(new Date(), user.timezone) }], skipDuplicates: true })
        .catch((e) => console.error("chat: streak day failed", e));
      // Keep the exchange so the conversation is still there tomorrow. The reply is already paid for, so a failure here only costs the saved copy.
      await saveExchange(user.id, user.course === "es" ? "es" : "fr", last.text, spoken, out)
        .catch((e) => console.error("chat: save failed", e));
      return Response.json({ ...out, balance: await balanceOf(root), ...(minute && { minute }) });
    } catch (e) {
      await spent; // tokens are billed even when the answer was unusable
      if (charged) await refund(root, charged, id);
      else await untalk(id);
      if (e instanceof AiError) {
        console.error("chat: no reply", e.message);
        return Response.json({ error: "Your partner could not answer just now. Your credits were not used, so try again.", balance: await balanceOf(root) }, { status: 502 });
      }
      throw e;
    }
  } catch (e) {
    if (e instanceof z.ZodError) return Response.json({ error: "We could not read that message. Try again." }, { status: 400 });
    return authFail(e);
  }
}
