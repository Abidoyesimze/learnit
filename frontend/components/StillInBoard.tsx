"use client";

import { useQuery } from "@tanstack/react-query";
import { Users } from "@/components/icons";
import { Button, Card } from "@/components/ui";
import { useApi } from "@/lib/useApi";
import type { summarizeStillIn } from "@learnit/backend/stillIn";

type Board = { status: "syncing" | "cancelled" } | ({ status: "ready" } & ReturnType<typeof summarizeStillIn>);

export function StillInBoard({ cohortId }: { cohortId: number }) {
  const api = useApi();
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ["still-in", cohortId],
    queryFn: ({ signal }) => api<Board>(`/api/cohorts/${cohortId}/still-in`, { signal }),
    refetchInterval: (query) => query.state.data?.status === "cancelled" ? false : 30_000,
  });

  if (data?.status === "cancelled") return null;
  return (
    <Card className="p-6">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
        <Users size={18} aria-hidden /> Still-in board
      </h2>
      {isError && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted">{data?.status === "ready" ? "Showing the last update." : "Could not load the board."}</p>
          <Button variant="outline" size="sm" loading={isFetching} onClick={() => void refetch()}>Retry</Button>
        </div>
      )}
      {data?.status === "ready" ? (
        <>
          <p className="mt-3 text-sm text-muted">
            <span className="text-2xl font-semibold tabular text-ink">{data.stillIn}</span> of {data.joined} still in
          </p>
          {data.joined > 0 && (
            <>
              <p className="mt-2 text-sm text-muted">Today stays open until each learner’s local day ends. Recorded Mercy days count.</p>
              <table className="mt-4 w-full text-sm tabular">
                <caption className="sr-only">Anonymous challenge progress by day</caption>
                <thead className="border-b border-line text-muted">
                  <tr>
                    <th scope="col" className="py-2 text-left font-medium">Day</th>
                    <th scope="col" className="py-2 text-right font-medium">Completed day</th>
                    <th scope="col" className="py-2 text-right font-medium">Completed every day so far</th>
                  </tr>
                </thead>
                <tbody>
                  {data.days.map(({ day, open, completed, onTrack }) => (
                    <tr key={day} className="border-b border-line last:border-0">
                      <th scope="row" className="py-2 text-left font-medium text-ink">{day}</th>
                      {open ? <>
                        <td className="py-2 text-right text-muted">{completed}</td>
                        <td className="py-2 text-right font-medium text-ink">{onTrack}</td>
                      </> : <td colSpan={2} className="py-2 text-right text-muted">Upcoming</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {data.joined === 0 && <p className="mt-2 text-sm text-muted">Waiting for the first participant.</p>}
        </>
      ) : !isError && (
        <p role="status" className="mt-3 text-sm text-muted">{data?.status === "syncing" ? "Updating participant counts…" : "Loading daily progress…"}</p>
      )}
    </Card>
  );
}
