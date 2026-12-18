"use client";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Wallet } from "@/components/icons";
import type { AdminUsers } from "@learnit/backend/handlers/adminUsers";
import { langOf } from "@/lib/languages";
import { cn } from "@/lib/cn";
import { Badge, Button, Notice, fieldClass } from "@/components/ui";
import { Card } from "@/components/admin/flat";
import { Sk } from "@/components/ui/Sk";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useAdminSession } from "@/components/admin/session";
import { DataTable, type Col } from "@/components/admin/DataTable";
import { AdminHeader, fmtDuration, shortAddr } from "@/components/admin/bits";

/** One row in either mode: the public fields always, the rest only for a signed-in admin wallet. */
type Row = { username: string | null; displayName: string | null; course: string; verified: boolean; lessonsPassed: number; joined: string; wallet?: string; flagged?: boolean; lastActive?: string | null; ubiClaims?: number; learningSeconds?: number };
type Loaded = AdminUsers & { denied?: 401 | 403 };

class ApiError extends Error { constructor(message: string, readonly status: number) { super(message); } }

const DAY_MS = 86_400_000;
const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const rtf = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
function ago(iso: string) {
  const ms = Date.now() - Date.parse(iso);
  if (ms < 3_600_000) return "Just now";
  if (ms < DAY_MS) return rtf.format(-Math.round(ms / 3_600_000), "hour");
  if (ms < 60 * DAY_MS) return rtf.format(-Math.round(ms / DAY_MS), "day");
  return rtf.format(-Math.round(ms / (30 * DAY_MS)), "month");
}
const ts = (iso: string | null) => (iso ? Date.parse(iso) : null);

const PUBLIC_COLS: Col<Row>[] = [
  { key: "person", header: "Person", value: (r) => r.username ?? r.displayName ?? r.wallet ?? "",
    render: (r) => (
      <div className="min-w-0">
        <p className="font-medium text-ink">{r.username ? `@${r.username}` : r.displayName ?? <span className="text-muted">No username</span>}</p>
        <p className="mt-0.5 text-xs text-muted">{r.username && r.displayName ? r.displayName : null}{r.wallet ? <>{r.username && r.displayName ? " · " : ""}<span title={r.wallet} className="font-mono">{shortAddr(r.wallet)}</span></> : null}</p>
      </div>
    ),
    exportValue: (r) => r.username },
  { key: "name", header: "Name", value: (r) => r.displayName, noView: true },
  { key: "course", header: "Learning", value: (r) => langOf(r.course).english },
  { key: "verified", header: "GoodDollar", value: (r) => (r.verified ? 1 : 0), exportValue: (r) => (r.verified ? "verified" : "not verified"), render: (r) => (r.verified ? <Badge tone="sage">Verified</Badge> : <span className="text-muted">No</span>) },
  { key: "passed", header: "Passed", align: "right", value: (r) => r.lessonsPassed },
  { key: "joined", header: "Joined", value: (r) => ts(r.joined), exportValue: (r) => r.joined, render: (r) => date(r.joined) },
];

/** Only a signed-in admin wallet gets these, because the server only sends them then. */
const ADMIN_COLS: Col<Row>[] = [
  { key: "wallet", header: "Wallet", value: (r) => r.wallet ?? "", noView: true },
  { key: "claims", header: "Claims", align: "right", value: (r) => r.ubiClaims ?? 0 },
  { key: "time", header: "Time", align: "right", value: (r) => r.learningSeconds ?? 0, render: (r) => (r.learningSeconds ? fmtDuration(r.learningSeconds) : <span className="text-muted">None</span>) },
  { key: "last", header: "Last active", value: (r) => ts(r.lastActive ?? null), exportValue: (r) => r.lastActive ?? "", render: (r) => (r.lastActive ? <span title={date(r.lastActive)}>{ago(r.lastActive)}</span> : <span className="text-muted">Never</span>) },
  { key: "flag", header: "Flagged", value: (r) => (r.flagged ? 1 : 0), exportValue: (r) => (r.flagged ? "yes" : "no"), render: (r) => (r.flagged ? <Badge tone="coral">Flagged</Badge> : null) },
];

const select = cn(fieldClass, "h-10 w-auto py-0 pr-8");

export default function Users() {
  const admin = useAdmin();
  const s = useAdminSession();
  const [verified, setVerified] = useState<"all" | "yes" | "no">("all");
  const [course, setCourse] = useState("all");
  const [flaggedOnly, setFlaggedOnly] = useState(false);

  // Everyone gets the public list. With an admin sign-in the server adds the personal details. If it refuses the sign-in
  // (expired, or the wallet is not on the list) the page falls back to the public list and says why.
  const q = useQuery({
    queryKey: ["admin", "users", s.session?.address, s.session?.issued],
    staleTime: 30_000, gcTime: 0, retry: false,
    queryFn: async (): Promise<Loaded> => {
      const get = (headers?: Record<string, string>) => fetch("/api/admin/users", { headers, cache: "no-store" });
      let res = await get(s.headers ?? undefined);
      let denied: Loaded["denied"];
      if (s.headers && (res.status === 401 || res.status === 403)) { denied = res.status; res = await get(); }
      if (!res.ok) throw new ApiError((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`, res.status);
      return { ...(await res.json()), denied };
    },
  });
  const failure = q.error instanceof ApiError ? q.error : null;
  // An expired sign-in is not an error to read about: ask again.
  useEffect(() => { if (q.data?.denied === 401) s.signOut(); }, [q.data?.denied, s]);

  const data = q.data;
  const isAdmin = data?.mode === "admin";
  const all = useMemo<Row[]>(() => data?.rows ?? [], [data]);
  const cols = useMemo(() => (isAdmin ? [...PUBLIC_COLS, ...ADMIN_COLS] : PUBLIC_COLS), [isAdmin]);
  const rows = useMemo(() => all.filter((r) =>
    (verified === "all" || r.verified === (verified === "yes")) && (course === "all" || r.course === course) && (!flaggedOnly || r.flagged)), [all, verified, course, flaggedOnly]);
  const courses = useMemo(() => Array.from(new Set(all.map((r) => r.course))), [all]);
  const stats = useMemo(() => {
    const week = Date.now() - 7 * DAY_MS;
    return { verified: all.filter((r) => r.verified).length, active: all.filter((r) => (ts(r.lastActive ?? null) ?? 0) > week).length, flagged: all.filter((r) => r.flagged).length };
  }, [all]);

  return (
    <div className="grid gap-4">
      <AdminHeader title="People" hint={isAdmin ? "Personal data: share exports only inside the team." : "Everyone with a username. Wallets and activity are shown to the admin wallet only."} />

      {data && !isAdmin && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm text-ink-2">
            {data.denied === 403 ? "This wallet is not on the admin list, so you are seeing the public list." : "Wallet, claims, learning time, last active and flags are for the admin wallet."}
            {s.error && <span className="mt-1 block text-danger">{s.error}</span>}
          </p>
          {!admin.address
            ? <Button variant="outline" size="sm" icon={Wallet} loading={admin.connecting} onClick={admin.connect} disabled={!admin.hasInjected}>Connect admin wallet</Button>
            : data.denied === 403 ? null
            : <Button size="sm" loading={s.signing} onClick={() => void s.signIn()}>Sign to see details</Button>}
        </Card>
      )}

      {q.isLoading ? (
        <Card className="grid gap-3 p-4">{[0, 1, 2, 3, 4].map((i) => <Sk key={i} className="h-10 rounded-input" />)}</Card>
      ) : failure ? (
        <Notice tone="danger" title={failure.status === 503 ? "The people list is not set up" : "We could not load people"}
          action={failure.status === 503 ? undefined : <Button variant="outline" size="sm" onClick={() => void q.refetch()}>Try again</Button>}>
          {failure.message}
        </Notice>
      ) : data ? (
        <>
          <p className="tabular text-sm text-muted">
            <span className="font-semibold text-ink">{data.total.toLocaleString("en-GB")}</span> people{data.truncated ? ` (newest ${data.rows.length.toLocaleString("en-GB")} shown)` : ""},{" "}
            <span className="font-semibold text-ink">{stats.verified.toLocaleString("en-GB")}</span> verified
            {isAdmin && <>, <span className="font-semibold text-ink">{stats.active.toLocaleString("en-GB")}</span> active this week</>}
            {isAdmin && stats.flagged ? <>, <span className="font-semibold text-coral-700">{stats.flagged}</span> flagged</> : null}.
          </p>

          <Card className="p-4">
            <DataTable label="People" rows={rows} cols={cols} rowKey={(r) => r.wallet ?? r.username ?? ""} initialSort={{ key: "joined", dir: "desc" }} exportName="learnit-people"
              searchText={(r) => `${r.username ?? ""} ${r.displayName ?? ""} ${r.wallet ?? ""}`} empty="No one matches these filters."
              filters={
                <>
                  <select aria-label="Filter by GoodDollar status" value={verified} onChange={(e) => setVerified(e.target.value as typeof verified)} className={select}>
                    <option value="all">All people</option><option value="yes">Verified</option><option value="no">Not verified</option>
                  </select>
                  <select aria-label="Filter by language" value={course} onChange={(e) => setCourse(e.target.value)} className={select}>
                    <option value="all">All languages</option>
                    {courses.map((c) => <option key={c} value={c}>{langOf(c).english}</option>)}
                  </select>
                  {isAdmin && <label className="inline-flex items-center gap-2 text-sm text-ink-2"><input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} className="size-4 accent-[var(--sage-600)]" />Flagged only</label>}
                </>
              } />
          </Card>
          <p className="text-xs text-muted">Updated {new Date(data.generatedAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}. Use Refresh above to reload.</p>
        </>
      ) : null}
    </div>
  );
}
