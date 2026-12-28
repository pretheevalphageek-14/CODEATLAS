"use client";

import { useQuery } from "@tanstack/react-query";
import { Gauge } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { GlassPanel } from "@/components/ui/glass-panel";
import { fetchPerformanceAnalysis, fetchRepositories } from "@/lib/api";
import { useUIStore } from "@/store/ui-store";

export default function PerformancePage() {
  const { selectedRepoId, setSelectedRepoId } = useUIStore();
  const { data: repos = [] } = useQuery({ queryKey: ["repositories"], queryFn: fetchRepositories });
  const repoId = selectedRepoId ?? repos[0]?.id ?? null;

  const { data } = useQuery({
    queryKey: ["performance-analysis", repoId],
    queryFn: () => fetchPerformanceAnalysis(repoId!),
    enabled: repoId !== null,
  });

  return (
    <AppShell breadcrumb="Performance" denseOverlay>
      <div className="space-y-4">
        <GlassPanel className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Gauge className="h-5 w-5 text-[var(--accent-copper)]" />
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                Performance & Query Intelligence
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Detects N+1 database queries in loops, blocking async calls, and unbounded queries
              </p>
            </div>
          </div>
          <select
            aria-label="Select repository"
            value={repoId ?? ""}
            onChange={(e) => setSelectedRepoId(Number(e.target.value) || null)}
            className="rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-xs text-white"
          >
            {repos.map((r) => (
              <option key={r.id} value={r.id}>{r.full_name}</option>
            ))}
          </select>
        </GlassPanel>

        <GlassPanel className="p-4 space-y-2.5">
          {!data || data.findings.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              No performance anti-patterns detected (or repository needs indexing).
            </p>
          ) : (
            data.findings.map((f, idx) => (
              <div key={idx} className="rounded-lg border border-white/10 bg-black/25 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-white">{f.symbol_name} · {f.category}</span>
                  <span className="rounded bg-[var(--accent-copper)]/20 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--accent-copper)]">
                    {f.severity}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-[var(--accent-blue)]">{f.file_path}:{f.line_number}</div>
                <p className="mt-1 text-xs text-zinc-300">{f.description}</p>
              </div>
            ))
          )}
        </GlassPanel>
      </div>
    </AppShell>
  );
}
