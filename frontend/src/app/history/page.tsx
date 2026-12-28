"use client";

import { useQuery } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { GlassPanel } from "@/components/ui/glass-panel";
import { fetchCodebaseHistory, fetchRepositories } from "@/lib/api";
import { useUIStore } from "@/store/ui-store";

export default function CodebaseHistoryPage() {
  const { selectedRepoId, setSelectedRepoId } = useUIStore();
  const { data: repos = [] } = useQuery({ queryKey: ["repositories"], queryFn: fetchRepositories });
  const repoId = selectedRepoId ?? repos[0]?.id ?? null;

  const { data } = useQuery({
    queryKey: ["codebase-history", repoId],
    queryFn: () => fetchCodebaseHistory(repoId!),
    enabled: repoId !== null,
  });

  return (
    <AppShell breadcrumb="Codebase History" denseOverlay>
      <div className="space-y-4">
        <GlassPanel className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 text-[var(--accent-blue)]" />
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                Codebase Time Machine
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Chronological timeline of indexing snapshots, scans, agent runs, and PR reviews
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
          {!data || data.events.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              No historical events recorded for this repository yet.
            </p>
          ) : (
            data.events.map((ev, idx) => (
              <div key={idx} className="rounded-lg border border-white/10 bg-black/25 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-white">{ev.title}</span>
                  <span className="rounded bg-[var(--accent-blue)]/15 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--accent-blue)]">
                    {ev.kind}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-300">{ev.detail}</p>
                <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">{ev.timestamp}</p>
              </div>
            ))
          )}
        </GlassPanel>
      </div>
    </AppShell>
  );
}
