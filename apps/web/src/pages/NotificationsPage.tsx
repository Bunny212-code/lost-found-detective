import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { fetchNotificationsApi, markNotificationReadApi } from "../api/client.js";
import { useAuth } from "../context/AuthContext.js";

export function NotificationsPage() {
  const { auth } = useAuth();
  const token = auth?.token ?? "";

  const query = useQuery({
    queryKey: ["notifications"],
    queryFn: () => fetchNotificationsApi(token),
    enabled: Boolean(token),
  });

  async function handleMarkRead(id: string) {
    await markNotificationReadApi(id, token);
    void query.refetch();
  }

  if (query.isLoading) return <p className="text-slate-300">Loading notifications...</p>;
  if (query.isError) return <p className="text-rose-400">Failed to load notifications.</p>;

  const list = query.data?.notifications ?? [];

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">Notifications</h1>
      {list.length === 0 ? (
        <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-slate-400">
          No notifications yet.
        </p>
      ) : (
        <div className="space-y-3">
          {list.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl border p-4 ${
                n.read
                  ? "border-slate-800 bg-slate-900/40 text-slate-400"
                  : "border-amber-500/40 bg-slate-900/80 text-slate-100"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-semibold">{n.subject}</h2>
                  <p className="mt-1 text-sm">{n.body}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {n.matchId && auth?.user.role === "owner" && (
                    <Link
                      to={`/verify/${n.matchId}`}
                      className="rounded bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950"
                    >
                      Verify
                    </Link>
                  )}
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n.id)}
                      className="rounded border border-slate-700 px-2.5 py-1 text-xs hover:bg-slate-800"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
