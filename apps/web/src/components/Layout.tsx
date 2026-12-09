import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { fetchHealth } from "../api/client.js";
import { useAuth } from "../context/AuthContext.js";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { auth, logout } = useAuth();
  const { data } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
  });

  const versionLabel = data?.version ? `v${data.version}` : "v0.1.0";
  const role = auth?.user.role;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/60 px-6 py-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4">
          <Link to="/" className="text-lg font-semibold tracking-tight text-amber-400">
            The Lost &amp; Found Detective
          </Link>

          <nav className="flex flex-wrap items-center gap-4 text-sm text-slate-300">
            <Link to="/" className="hover:text-white">
              Home
            </Link>
            {role === "owner" && (
              <>
                <Link to="/report/lost" className="hover:text-white">
                  Report Lost
                </Link>
                <Link to="/my-reports" className="hover:text-white">
                  My Reports
                </Link>
              </>
            )}
            {role === "finder" && (
              <>
                <Link to="/report/found" className="hover:text-white">
                  Report Found
                </Link>
                <Link to="/my-reports" className="hover:text-white">
                  My Reports
                </Link>
              </>
            )}
            {role === "staff" && (
              <Link to="/staff" className="hover:text-white">
                Staff Desk
              </Link>
            )}
            {auth ? (
              <>
                <Link to="/notifications" className="hover:text-white">
                  Notifications
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="rounded border border-slate-700 px-2.5 py-1 text-xs hover:bg-slate-800"
                >
                  Logout ({auth.user.role})
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="hover:text-white">
                  Login
                </Link>
                <Link
                  to="/register"
                  className="rounded bg-amber-500 px-3 py-1 font-medium text-slate-950 hover:bg-amber-400"
                >
                  Register
                </Link>
              </>
            )}
            <span className="font-mono text-xs text-slate-500">{versionLabel}</span>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-8">{children}</main>
    </div>
  );
}
