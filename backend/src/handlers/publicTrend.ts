import { db } from "../db";
import { LEARNING_CAP_SECONDS } from "../learningTime";

/** The ranges the admin charts offer. Short ranges are shown by day, longer ones by week or month, so a chart never has more than about 60 bars. */
const RANGES = {
  "14d": { unit: "day", count: 14 },
  "30d": { unit: "day", count: 30 },
  "90d": { unit: "week", count: 13 },
  "6m": { unit: "week", count: 26 },
  "12m": { unit: "month", count: 12 },
  all: { unit: "month", count: 36 },
} as const;
export type TrendRange = keyof typeof RANGES;

type Row = { bucket: Date; signups: bigint; active: bigint; passed: bigint; seconds: bigint | null; claims: bigint; claimers: bigint; ubi: string | null };

const TTL_MS = 5 * 60_000;
const cache = new Map<string, { at: number; body: unknown }>();

/**
 * Public, aggregate-only trend numbers for the admin charts: one row per day, week or month (UTC), oldest first.
 * `active` and `claimers` are people counted once within the bucket, not the sum of daily counts. No names, wallets or per-person rows.
 * `?range=14d|30d|90d|6m|12m|all`. Cached for five minutes per range.
 */
export async function GET(req: Request) {
  try {
    const asked = new URL(req.url).searchParams.get("range") ?? "30d";
    const range = (asked in RANGES ? asked : "30d") as TrendRange;
    const hit = cache.get(range);
    if (hit && Date.now() - hit.at < TTL_MS) return json(hit.body);

    const { unit, count } = RANGES[range];
    // Fixed strings from the table above (never user input), so they are safe to put in the SQL.
    const u = unit, step = `1 ${unit}`, back = `${count - 1} ${unit}s`;
    const rows = await db.$queryRawUnsafe<Row[]>(`
      WITH b AS (
        SELECT generate_series(date_trunc('${u}', NOW() AT TIME ZONE 'UTC') - INTERVAL '${back}', date_trunc('${u}', NOW() AT TIME ZONE 'UTC'), INTERVAL '${step}') AS bucket),
      s AS (SELECT date_trunc('${u}', "createdAt" AT TIME ZONE 'UTC') AS bucket, COUNT(*) AS signups FROM users GROUP BY 1),
      a AS (SELECT date_trunc('${u}', "createdAt" AT TIME ZONE 'UTC') AS bucket, COUNT(DISTINCT "userId") AS active,
                   COUNT(*) FILTER (WHERE passed) AS passed, SUM(LEAST("durationS", ${Number(LEARNING_CAP_SECONDS)}::int)) AS seconds
            FROM lesson_attempts GROUP BY 1),
      c AS (SELECT date_trunc('${u}', "claimedAt" AT TIME ZONE 'UTC') AS bucket, COUNT(*) AS claims, COUNT(DISTINCT "userId") AS claimers, SUM(amount::numeric)::text AS ubi
            FROM ubi_claims GROUP BY 1)
      SELECT b.bucket, COALESCE(s.signups, 0) AS signups, COALESCE(a.active, 0) AS active, COALESCE(a.passed, 0) AS passed, a.seconds,
             COALESCE(c.claims, 0) AS claims, COALESCE(c.claimers, 0) AS claimers, c.ubi
      FROM b LEFT JOIN s USING (bucket) LEFT JOIN a USING (bucket) LEFT JOIN c USING (bucket) ORDER BY b.bucket ASC`);
    // "All" starts at the first month with anything in it, not at the earliest month the chart could show.
    const first = range === "all" ? Math.max(0, rows.findIndex((r) => r.signups > 0n || r.active > 0n || r.claims > 0n)) : 0;
    const body = {
      range, unit,
      buckets: rows.slice(first).map((r) => ({
        start: r.bucket.toISOString().slice(0, 10),
        signups: Number(r.signups), active: Number(r.active), passed: Number(r.passed), seconds: Number(r.seconds ?? 0),
        claims: Number(r.claims), claimers: Number(r.claimers), ubi: (r.ubi ?? "0").split(".")[0],
      })),
    };
    cache.set(range, { at: Date.now(), body });
    return json(body);
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Trends are unavailable right now" }, { status: 503 });
  }
}

const json = (body: unknown) => Response.json(body, { headers: { "cache-control": "public, s-maxage=300, stale-while-revalidate=600" } });
