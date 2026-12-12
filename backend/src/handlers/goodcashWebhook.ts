import { verifyWebhook } from "@goodcash/sdk/server";

/**
 * GoodCash posts here on every cash-out status change. There is nothing of ours to credit - GoodCash pays the
 * bank directly, LearnIt holds no balance on a user's behalf - so for now this only has to do what the go-live
 * checklist requires: verify the signature, answer fast, and never choke on a replay. A persisted record (for
 * an in-app cash-out history, say) can be added later; there is no state to reconcile without one yet.
 */
export async function POST(req: Request) {
  const secret = process.env.GOODCASH_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Webhook not configured" }, { status: 503 });
  const rawBody = await req.text();
  try {
    const event = await verifyWebhook(rawBody, req.headers.get("goodcash-signature"), secret);
    console.log("goodcash webhook", event.type, event.id, (event.data as { id?: string })?.id);
    return Response.json({ received: true });
  } catch (e) {
    console.error("goodcash webhook rejected", e instanceof Error ? e.message : e);
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }
}
