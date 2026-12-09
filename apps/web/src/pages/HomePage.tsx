import { useQuery } from "@tanstack/react-query";
import { fetchHealth } from "../api/client.js";

export function HomePage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
  });

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">AI-Powered Lost &amp; Found Platform</h1>
        <p className="max-w-2xl text-slate-300">
          Multimodal matching, hidden-attribute ownership verification, and coordinated recovery
          through specialized agents.
        </p>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-400">
          System Health
        </h2>

        {isLoading && <p className="text-slate-300">Checking API and database status...</p>}

        {isError && (
          <p className="text-rose-400">
            Unable to reach /health: {error instanceof Error ? error.message : "Unknown error"}
          </p>
        )}

        {data && (
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-slate-400">API Status</dt>
              <dd
                className={`mt-1 font-mono text-sm font-semibold ${
                  data.status === "ok" ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {data.status}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Database</dt>
              <dd
                className={`mt-1 font-mono text-sm font-semibold ${
                  data.db === "ok" ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {data.db}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Version</dt>
              <dd className="mt-1 font-mono text-sm text-slate-200">{data.version}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Uptime</dt>
              <dd className="mt-1 font-mono text-sm text-slate-200">{data.uptime}s</dd>
            </div>
          </dl>
        )}
      </div>
    </section>
  );
}
