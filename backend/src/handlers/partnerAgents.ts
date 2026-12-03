import { db } from "../db";
import { partnerFail, requireLead, requirePartner } from "../partnerAuth";
import { cleanEmail, cleanName } from "../partnerRoles";

const noStore = { "cache-control": "private, no-store" };
const MAX_AGENTS = 200;

/** The lead adds an agent by the email they will sign in with. Adding the same email again brings back a removed agent instead of failing. */
export async function POST(req: Request) {
  try {
    const s = await requirePartner(req);
    requireLead(s);
    const b = (await req.json().catch(() => ({}))) as { name?: unknown; email?: unknown };
    const name = cleanName(b.name), email = cleanEmail(b.email);
    if (!name) return Response.json({ error: "Enter the agent's name." }, { status: 400, headers: noStore });
    if (!email) return Response.json({ error: "Enter the email they will sign in with." }, { status: 400, headers: noStore });
    const existing = await db.partnerAgent.findUnique({ where: { email } });
    if (existing?.active) return Response.json({ error: "That email is already an agent." }, { status: 409, headers: noStore });
    if (!existing && (await db.partnerAgent.count({ where: { partner: "blocstreet", active: true } })) >= MAX_AGENTS) {
      return Response.json({ error: `A team can have up to ${MAX_AGENTS} agents.` }, { status: 400, headers: noStore });
    }
    const agent = existing
      ? await db.partnerAgent.update({ where: { id: existing.id }, data: { active: true, name } })
      : await db.partnerAgent.create({ data: { name, email } });
    return Response.json({ id: agent.id, restored: !!existing }, { status: existing ? 200 : 201, headers: noStore });
  } catch (e) {
    return partnerFail(e);
  }
}

/** Removes an agent (they lose access, their log and the people they brought stay), or brings one back with { active: true }. */
async function setActive(req: Request, id: string, active: boolean) {
  try {
    const s = await requirePartner(req);
    requireLead(s);
    const found = await db.partnerAgent.findFirst({ where: { id, partner: "blocstreet" } });
    if (!found) return Response.json({ error: "Not found" }, { status: 404, headers: noStore });
    await db.partnerAgent.update({ where: { id }, data: { active } });
    return Response.json({ ok: true, active }, { headers: noStore });
  } catch (e) {
    return partnerFail(e);
  }
}

export const DELETE = (req: Request, { params }: { params: { id: string } }) => setActive(req, params.id, false);
export const PATCH = async (req: Request, { params }: { params: { id: string } }) => {
  const b = (await req.clone().json().catch(() => ({}))) as { active?: unknown };
  return setActive(req, params.id, b.active !== false);
};
