import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { fetchMatchesApi, fetchMyItemsApi } from "../api/client.js";
import { useAuth } from "../context/AuthContext.js";

export function MyReportsPage() {
  const { auth } = useAuth();
  const token = auth?.token ?? "";

  const itemsQuery = useQuery({
    queryKey: ["my-items"],
    queryFn: () => fetchMyItemsApi(token),
    enabled: Boolean(token),
    refetchInterval: (q) =>
      q.state.data?.items.some((i) => i.status === "analysing") ? 3000 : false,
  });

  const matchesQuery = useQuery({
    queryKey: ["my-matches"],
    queryFn: () => fetchMatchesApi(token),
    enabled: Boolean(token),
    refetchInterval: 5000,
  });

  if (itemsQuery.isLoading) {
    return <p className="text-slate-300">Loading your reports...</p>;
  }

  if (itemsQuery.isError) {
    return (
      <p className="text-rose-400">
        Error loading reports:{" "}
        {itemsQuery.error instanceof Error ? itemsQuery.error.message : "Unknown error"}
      </p>
    );
  }

  const items = itemsQuery.data?.items ?? [];
  const matches = matchesQuery.data?.matches ?? [];

  return (
    <section className="space-y-8">
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">My Reports</h1>
        {items.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-slate-400">
            You have not submitted any reports yet.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-100">{item.title}</h2>
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-amber-300">
                    {item.status === "analysing" ? "Analysing photo..." : item.status}
                  </span>
                </div>
                <p className="text-sm text-slate-300">{item.description}</p>
                <p className="text-xs text-slate-400">
                  {item.locationText} • {new Date(item.eventTime).toLocaleString()}
                </p>
                {item.status === "reported" && (
                  <p className="text-xs text-slate-400">Searching for matches...</p>
                )}
                {item.needsReview && (
                  <p className="text-xs text-amber-400">Flagged for manual staff review</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-bold">Matches</h2>
        {matches.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-slate-400">
            No matches found yet.
          </p>
        ) : (
          <div className="space-y-3">
            {matches.map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">
                      {m.lostTitle} ↔ {m.foundTitle}
                    </span>
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-xs text-emerald-300">
                      {m.score}%
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
                      {m.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300">{m.reasoning}</p>
                </div>

                {auth?.user.role === "owner" && !m.passed && !m.locked && (
                  <Link
                    to={`/verify/${m.id}`}
                    className="shrink-0 rounded bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    Verify Ownership
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
