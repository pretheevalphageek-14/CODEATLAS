"use client";

import { useQuery } from "@tanstack/react-query";
import { Database } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { GlassPanel } from "@/components/ui/glass-panel";
import { fetchDatabaseIntelligence, fetchRepositories } from "@/lib/api";
import { useUIStore } from "@/store/ui-store";

export default function DatabaseIntelligencePage() {
  const { selectedRepoId, setSelectedRepoId } = useUIStore();
  const { data: repos = [] } = useQuery({ queryKey: ["repositories"], queryFn: fetchRepositories });
  const repoId = selectedRepoId ?? repos[0]?.id ?? null;

  const { data } = useQuery({
    queryKey: ["db-intelligence", repoId],
    queryFn: () => fetchDatabaseIntelligence(repoId!),
    enabled: repoId !== null,
  });

  return (
    <AppShell breadcrumb="Database Intelligence" denseOverlay>
      <div className="space-y-4">
        <GlassPanel className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Database className="h-5 w-5 text-[var(--accent-copper)]" />
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                Database Schema Intelligence
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Extracted ORM entities, SQL tables, and column mappings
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

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {!data || data.models.length === 0 ? (
            <GlassPanel className="p-8 text-center text-xs text-[var(--text-muted)] md:col-span-2">
              No database models discovered yet. Run Deep Analysis in Reverse Engineering Studio first.
            </GlassPanel>
          ) : (
            data.models.map((m, idx) => (
              <GlassPanel key={idx} className="p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-white">{m.model_name}{m.table_name ? ` (${m.table_name})` : ""}</span>
                  <span className="text-[var(--accent-copper)]">{m.orm}</span>
                </div>
                <div className="font-mono text-[11px] text-[var(--text-muted)]">{m.file_path}:{m.line_number}</div>
                <div className="flex flex-wrap gap-1">
                  {m.fields.map((f) => (
                    <span key={f} className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">{f}</span>
                  ))}
                </div>
              </GlassPanel>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
