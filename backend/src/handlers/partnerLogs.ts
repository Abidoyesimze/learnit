import { db } from "../db";
import { partnerFail, requireAgent, requirePartner } from "../partnerAuth";
import { validateLog } from "../partnerRoles";

const noStore = { "cache-control": "private, no-store" };

/** An agent logs a count of talks for a day, or a field note. Always written to their own record, never to someone else's. */
export async function POST(req: Request) {
  try {
    const s = await requirePartner(req);
    requireAgent(s);
    const v = validateLog(await req.json().catch(() => null));
    if (!v.ok) return Response.json({ error: v.error }, { status: 400, headers: noStore });
    const row = await db.agentLog.create({
      data: { agentId: s.agent.id, kind: v.value.kind, day: v.value.day, count: v.value.kind === "talk" ? v.value.count : 0, text: v.value.kind === "note" ? v.value.text : null },
    });
    return Response.json({ id: row.id }, { status: 201, headers: noStore });
  } catch (e) {
    return partnerFail(e);
  }
}

/** An agent deletes one of their own entries (a typo, a double count). The lead cannot, so an agent's record is theirs. */
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const s = await requirePartner(req);
    requireAgent(s);
    const { count } = await db.agentLog.deleteMany({ where: { id: params.id, agentId: s.agent.id } });
    return count ? Response.json({ ok: true }, { headers: noStore }) : Response.json({ error: "Not found" }, { status: 404, headers: noStore });
  } catch (e) {
    return partnerFail(e);
  }
}
