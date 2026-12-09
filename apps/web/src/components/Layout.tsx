import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { fetchHealth } from "../api/client.js";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { data } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
  });

  const versionLabel = data?.version ? `v${data.version}` : "v0.1.0";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/60 px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <span className="text-lg font-semibold tracking-tight text-amber-400">
            The Lost &amp; Found Detective
          </span>
          <span className="font-mono text-xs text-slate-400">{versionLabel}</span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10">{children}</main>
    </div>
  );
}
