import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { fetchHealth } from "../api/client.js";
import { useAuth } from "../context/AuthContext.js";

export function HomePage() {
  const { auth } = useAuth();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
  });

  const lostHref = auth?.user.role === "owner" ? "/report/lost" : "/register?role=owner";
  const foundHref = auth?.user.role === "finder" ? "/report/found" : "/register?role=finder";

  return (
    <section className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">AI-Powered Lost &amp; Found Platform</h1>
        <p className="max-w-2xl text-slate-300">
          Multimodal matching, hidden-attribute ownership verification, and coordinated recovery
          through specialized agents.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          to={lostHref}
          className="flex flex-col justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 p-6 transition hover:bg-amber-500/20"
        >
          <div>
            <h2 className="text-xl font-bold text-amber-300">I lost something</h2>
            <p className="mt-1 text-sm text-slate-300">
              Submit a lost item report and let our AI detective search for matches.
            </p>
          </div>
          <span className="mt-4 text-xs font-semibold uppercase tracking-wider text-amber-400">
            Report Lost Item →
          </span>
        </Link>

        <Link
          to={foundHref}
          className="flex flex-col justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-6 transition hover:bg-emerald-500/20"
        >
          <div>
            <h2 className="text-xl font-bold text-emerald-300">I found something</h2>
            <p className="mt-1 text-sm text-slate-300">
              Upload a photo and location so the rightful owner can verify and reclaim it.
            </p>
          </div>
          <span className="mt-4 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            Report Found Item →
          </span>
        </Link>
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
