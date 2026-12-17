import { z } from "zod";
import { requireUser, authFail } from "../auth";
import { clearHistory, loadHistory } from "../chatHistory";

const noStore = { "cache-control": "no-store" };
const Lang = z.enum(["fr", "es"]);
const langOf = (req: Request, course: string) => {
  const q = new URL(req.url).searchParams.get("lang");
  return Lang.safeParse(q ?? course).data ?? "fr";
};

/** The signed-in person's saved chat with Joe in one language (their course by default). Only their own: the person comes from the sign-in, never from the request. */
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    return Response.json({ messages: await loadHistory(user.id, langOf(req, user.course)) }, { headers: noStore });
  } catch (e) { return authFail(e); }
}

/** Deletes the signed-in person's saved chat in that language ("New chat"). */
export async function DELETE(req: Request) {
  try {
    const user = await requireUser(req);
    return Response.json({ deleted: await clearHistory(user.id, langOf(req, user.course)) }, { headers: noStore });
  } catch (e) { return authFail(e); }
}
