import { db } from "./db";

/**
 * Whether a code is already spoken for: it is another agent's code, or it is somebody's username. The two share one space on purpose, because both
 * are used after ?ref= in a link. `exceptAgentId` lets an agent keep their own code when it is looked at again.
 */
export async function codeInUse(code: string, exceptAgentId?: string): Promise<boolean> {
  const [agent, user] = await Promise.all([
    db.partnerAgent.findUnique({ where: { code }, select: { id: true } }),
    db.user.findUnique({ where: { username: code }, select: { id: true } }),
  ]);
  return (!!agent && agent.id !== exceptAgentId) || !!user;
}

/** Whether a username would collide with an agent's code. Checked when someone picks a username, so a person cannot take over an agent's link. */
export async function isAgentCode(name: string): Promise<boolean> {
  return !!(await db.partnerAgent.findUnique({ where: { code: name }, select: { id: true } }));
}
