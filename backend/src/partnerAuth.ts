import type { PartnerAgent, User } from "@prisma/client";
import { requireUser, authFail } from "./auth";
import { db } from "./db";
import { isLead, type PartnerRole } from "./partnerRoles";

export class PartnerAuthError extends Error {
  constructor(message: string, readonly status: 403 = 403) { super(message); }
}

export type PartnerSession = { user: User } & ({ role: "lead"; agent: null } | { role: "agent"; agent: PartnerAgent });

/**
 * Who is asking. The person signs in with Privy like everyone else (requireUser checks the token). They are the lead when their email is in
 * PARTNER_LEAD_EMAILS, an agent when an active agent record carries their email or is already linked to them, and nobody otherwise.
 * An agent's record is linked to their user the first time they get through here, which is what ties their invite code (their username) to them.
 */
export async function requirePartner(req: Request): Promise<PartnerSession> {
  const user = await requireUser(req);
  if (isLead(user.email)) return { user, role: "lead", agent: null };

  const email = user.email?.trim().toLowerCase() || null;
  let agent = await db.partnerAgent.findFirst({
    where: { partner: "blocstreet", active: true, OR: [{ userId: user.id }, ...(email ? [{ userId: null, email }] : [])] },
  });
  if (!agent) throw new PartnerAuthError("This page is for Blocstreet's team. Ask your lead to add the email you signed in with.");
  if (!agent.userId) {
    try { agent = await db.partnerAgent.update({ where: { id: agent.id }, data: { userId: user.id } }); }
    catch (e) {
      // Already linked to another sign-in (a second account with the same email). Do not take it over.
      if ((e as { code?: string }).code === "P2002") throw new PartnerAuthError("This agent is already linked to another account.");
      throw e;
    }
  }
  return { user, role: "agent", agent };
}

export function requireLead(s: PartnerSession): asserts s is Extract<PartnerSession, { role: "lead" }> {
  if (s.role !== "lead") throw new PartnerAuthError("Only the team lead can do this.");
}
export function requireAgent(s: PartnerSession): asserts s is Extract<PartnerSession, { role: "agent" }> {
  if (s.role !== "agent") throw new PartnerAuthError("Only an agent can log this.");
}

export const partnerRole = (s: PartnerSession): PartnerRole => s.role;

/** Maps a thrown error to a response. Not signed in is 401, signed in but not on the team is 403, never cached. */
export function partnerFail(e: unknown) {
  if (e instanceof PartnerAuthError) return Response.json({ error: e.message }, { status: e.status, headers: { "cache-control": "no-store" } });
  return authFail(e);
}
