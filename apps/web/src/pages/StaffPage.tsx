import { useQuery } from "@tanstack/react-query";
import { fetchStaffOverviewApi, markReturnedApi } from "../api/client.js";
import { useAuth } from "../context/AuthContext.js";

export function StaffPage() {
  const { auth } = useAuth();
  const token = auth?.token ?? "";

  const query = useQuery({
    queryKey: ["staff-overview"],
    queryFn: () => fetchStaffOverviewApi(token),
    enabled: Boolean(token),
    refetchInterval: 10_000,
  });

  async function handleMarkReturned(matchId: string) {
    await markReturnedApi(matchId, token);
    void query.refetch();
  }

  if (query.isLoading) return <p className="text-slate-300">Loading staff desk...</p>;
  if (query.isError) return <p className="text-rose-400">Failed to load staff overview.</p>;

  const data = query.data;
  if (!data) return null;

  return (
    <section className="space-y-8">
      <h1 className="text-2xl font-bold">Staff Desk</h1>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">All Matches &amp; Flagged Cases</h2>
        {data.matches.length === 0 ? (
          <p className="text-sm text-slate-400">No matches recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {data.matches.map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {m.lostTitle} ↔ {m.foundTitle}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs">
                      {m.score}% • {m.status}
                    </span>
                    {m.locked && (
                      <span className="rounded bg-rose-500/20 px-2 py-0.5 text-xs text-rose-300">
                        LOCKED
                      </span>
                    )}
                    {m.flagged && (
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs text-amber-300">
                        FLAGGED
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">{m.reasoning}</p>
                </div>

                {m.status === "verified" && (
                  <button
                    type="button"
                    onClick={() => handleMarkReturned(m.id)}
                    className="shrink-0 rounded bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    Mark Returned
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Agent Activity Timeline</h2>
        {data.agentLogs.length === 0 ? (
          <p className="text-sm text-slate-400">No agent activity yet.</p>
        ) : (
          <div className="space-y-2">
            {data.agentLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-amber-300">{log.agentName}</span>
                  <span className="text-slate-400">
                    {log.durationMs}ms • {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 font-mono text-slate-300">{JSON.stringify(log.outputSummary)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
