import { db } from "../db";
import { pickCode, validateCode } from "../agentCodes";
import { codeInUse } from "../partnerCodes";
import { partnerFail, requireLead, requirePartner } from "../partnerAuth";
import { cleanEmail, cleanName } from "../partnerRoles";

const noStore = { "cache-control": "private, no-store" };
const MAX_AGENTS = 200;
const bad = (error: string, status = 400) => Response.json({ error }, { status, headers: noStore });

/**
 * The lead adds an agent by name and the email they will sign in to the dashboard with. The agent gets an invite code straight away, with no LearnIt
 * account needed: the lead can type one (`code`), or it is made from the name (ada, then ada2 if taken). Adding the same email again brings back a
 * removed agent, keeping their code.
 */
export async function POST(req: Request) {
  try {
    const s = await requirePartner(req);
    requireLead(s);
    const b = (await req.json().catch(() => ({}))) as { name?: unknown; email?: unknown; code?: unknown };
    const name = cleanName(b.name), email = cleanEmail(b.email);
    if (!name) return bad("Enter the agent's name.");
    if (!email) return bad("Enter the email they will sign in with.");
    const existing = await db.partnerAgent.findUnique({ where: { email } });
    if (existing?.active) return bad("That email is already an agent.", 409);
    if (existing) {
      const back = await db.partnerAgent.update({ where: { id: existing.id }, data: { active: true, name } });
      return Response.json({ id: back.id, code: back.code, restored: true }, { headers: noStore });
    }
    if ((await db.partnerAgent.count({ where: { partner: "blocstreet", active: true } })) >= MAX_AGENTS) return bad(`A team can have up to ${MAX_AGENTS} agents.`);

    let code: string | null;
    if (typeof b.code === "string" && b.code.trim()) {
      const v = validateCode(b.code);
      if (!v.ok) return bad(v.reason);
      if (await codeInUse(v.value)) return bad("That code is already used. Try another.", 409);
      code = v.value;
    } else {
      code = await pickCode(name, codeInUse);
      if (!code) return bad("Could not make a code. Type one instead.", 500);
    }
    try {
      const agent = await db.partnerAgent.create({ data: { name, email, code } });
      return Response.json({ id: agent.id, code: agent.code, restored: false }, { status: 201, headers: noStore });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") return bad("That code or email was just taken. Try again.", 409);
      throw e;
    }
  } catch (e) {
    return partnerFail(e);
  }
}

/** Removes an agent (they lose access, their log and the people they brought stay), or brings one back. */
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  return setActive(req, params.id, false);
}

/** { active: true } brings an agent back; { code } changes their code. Links already shared with the old code stop counting, so the page asks first. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const b = (await req.clone().json().catch(() => ({}))) as { active?: unknown; code?: unknown };
  if (typeof b.code === "string") return changeCode(req, params.id, b.code);
  return setActive(req, params.id, b.active !== false);
}

async function setActive(req: Request, id: string, active: boolean) {
  try {
    const s = await requirePartner(req);
    requireLead(s);
    const found = await db.partnerAgent.findFirst({ where: { id, partner: "blocstreet" } });
    if (!found) return bad("Not found", 404);
    await db.partnerAgent.update({ where: { id }, data: { active } });
    return Response.json({ ok: true, active }, { headers: noStore });
  } catch (e) {
    return partnerFail(e);
  }
}

async function changeCode(req: Request, id: string, raw: string) {
  try {
    const s = await requirePartner(req);
    requireLead(s);
    const found = await db.partnerAgent.findFirst({ where: { id, partner: "blocstreet" } });
    if (!found) return bad("Not found", 404);
    const v = validateCode(raw);
    if (!v.ok) return bad(v.reason);
    if (v.value === found.code) return Response.json({ ok: true, code: found.code }, { headers: noStore });
    if (await codeInUse(v.value, found.id)) return bad("That code is already used. Try another.", 409);
    try {
      await db.partnerAgent.update({ where: { id }, data: { code: v.value } });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") return bad("That code was just taken. Try another.", 409);
      throw e;
    }
    return Response.json({ ok: true, code: v.value }, { headers: noStore });
  } catch (e) {
    return partnerFail(e);
  }
}
