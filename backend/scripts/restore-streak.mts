// Restores a streak that broke on missed days, by adding those days to the person's record, marked as covered (frozen) so they show as
// a freeze and not as a lesson. It uses no banked freeze and touches no rewards or points.
//   npx tsx --env-file=../.env scripts/restore-streak.mts samm                          (dry run: shows the last 14 days and nothing changes)
//   npx tsx --env-file=../.env scripts/restore-streak.mts samm 2026-12-10 2026-12-11     (dry run: shows what these days would do)
//   npx tsx --env-file=../.env scripts/restore-streak.mts samm 2026-12-10 2026-12-11 --apply
// Run it from the backend folder. Only the dates you list are added, and only if they are missing.
import { db } from "../src/db";
import { streakCount } from "../src/streak";

const apply = process.argv.includes("--apply");
const [name, ...rest] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!name) throw new Error("give a username, then optionally the dates (YYYY-MM-DD) to restore");
const dates = rest;
for (const d of dates) if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`not a date: ${d}`);

const user = await db.user.findUnique({ where: { username: name.replace(/^@/, "").toLowerCase() }, select: { id: true, timezone: true } });
if (!user) { console.log(`@${name}: no such user`); process.exit(1); }
const today = new Intl.DateTimeFormat("en-CA", { timeZone: user.timezone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const rows = await db.streakDay.findMany({ where: { userId: user.id }, select: { date: true, frozen: true }, orderBy: { date: "desc" }, take: 60 });
const have = new Set(rows.map((r) => r.date));
console.log(`@${name}: timezone ${user.timezone || "UTC"}, today there is ${today}, streak now ${streakCount([...have], today)}`);
console.log("Last days on record (newest first):", rows.slice(0, 14).map((r) => r.date + (r.frozen ? " (frozen)" : "")).join(", ") || "none");

const add = dates.filter((d) => !have.has(d));
if (dates.length) {
  const after = streakCount([...have, ...add], today);
  console.log(`Adding ${add.length} day(s): ${add.join(", ") || "none, all already there"}. Streak would be ${after}${apply ? "" : " (dry run)"}`);
  if (apply && add.length) {
    await db.streakDay.createMany({ data: add.map((date) => ({ userId: user.id, date, frozen: true })), skipDuplicates: true });
    console.log("Done.");
  }
}
await db.$disconnect();
