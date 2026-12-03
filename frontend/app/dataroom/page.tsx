"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Notice } from "@/components/ui";
import { Sk } from "@/components/ui/Sk";
import { API, Dashboard, Shell, type Data } from "@/components/blocstreet/Dashboard";
import { DataroomSignIn, NotOnTeam } from "@/components/blocstreet/DataroomSignIn";
import { ApiError, useApi } from "@/lib/useApi";
import { useAuth } from "@/lib/useAuth";

/** The Dataroom. One address, two views: the team lead sees every agent, an agent sees only their own people and log. Sign-in is Privy. */
export default function DataroomPage() {
  const { ready, authenticated, logout, email } = useAuth();
  const api = useApi();
  const qc = useQueryClient();
  const { data, error, isLoading } = useQuery({
    queryKey: ["partner-blocstreet"], queryFn: () => api<Data>(API), enabled: ready && authenticated,
    retry: (count, e) => !(e instanceof ApiError && (e.status === 401 || e.status === 403)) && count < 2, refetchOnWindowFocus: false,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["partner-blocstreet"] });

  if (!ready || (authenticated && isLoading)) return <Shell><div role="status" aria-busy="true" aria-label="Loading" className="space-y-6"><Sk className="h-8 w-48" /><Sk className="h-20 w-full" /><Sk className="h-64 w-full" /></div></Shell>;
  if (!authenticated) return <DataroomSignIn />;
  if (error instanceof ApiError && error.status === 403) return <NotOnTeam message={error.message} />;
  if (error || !data) return <Shell><Notice tone="danger" title="We could not load this page" action={<Button variant="outline" size="sm" onClick={() => refresh()}>Try again</Button>}>Check your connection, then try again.</Notice></Shell>;
  return <Dashboard data={data} user={{ email }} refresh={refresh} onSignOut={() => logout()} />;
}
