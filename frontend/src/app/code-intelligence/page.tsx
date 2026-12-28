"use client";

import { useQuery } from "@tanstack/react-query";
import { Code2, CopyCheck, History, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { GlassPanel } from "@/components/ui/glass-panel";
import {
  fetchDeadSymbols,
  fetchDuplicateChunks,
  fetchIndexVersions,
  fetchRepositories,
} from "@/lib/api";
import { useUIStore } from "@/store/ui-store";

export default function CodeIntelligencePage() {
  const { selectedRepoId, setSelectedRepoId } = useUIStore();
  const { data: repos = [] } = useQuery({ queryKey: ["repositories"], queryFn: fetchRepositories });
  const repoId = selectedRepoId ?? repos[0]?.id ?? null;

  const { data: dups } = useQuery({
    queryKey: ["code-intel-dups", repoId],
    queryFn: () => fetchDuplicateChunks(repoId!),
    enabled: repoId !== null,
  });
  const { data: dead } = useQuery({
    queryKey: ["code-intel-dead", repoId],
    queryFn: () => fetchDeadSymbols(repoId!),
    enabled: repoId !== null,
  });
  const { data: versions } = useQuery({
    queryKey: ["code-intel-versions", repoId],
    queryFn: () => fetchIndexVersions(repoId!),
    enabled: repoId !== null,
  });

  return (
    <AppShell breadcrumb="Code Intelligence" denseOverlay>
      <div className="space-y-4">
        <GlassPanel className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Code2 className="h-5 w-5 text-[var(--accent-blue)]" />
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                Code Intelligence
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                AST duplicate clone detection, dead symbol candidates, and index versioning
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

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <GlassPanel className="p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-display uppercase text-white">
              <CopyCheck className="h-4 w-4 text-[var(--accent-blue)]" /> Duplicate AST Blocks ({dups?.duplicate_groups.length ?? 0})
            </div>
            {(dups?.duplicate_groups ?? []).map((g) => (
              <div key={g.fingerprint} className="rounded border border-white/10 bg-black/25 p-2.5 text-xs">
                <div className="font-mono text-[var(--accent-copper)]">{g.occurrences} occurrences · #{g.fingerprint}</div>
                {g.locations.map((l, idx) => (
                  <div key={idx} className="font-mono text-[11px] text-zinc-300">
                    {l.file_path}:{l.start_line} ({l.symbol_name})
                  </div>
                ))}
              </div>
            ))}
            {(!dups || dups.duplicate_groups.length === 0) && (
              <p className="text-xs text-[var(--text-muted)]">No duplicate AST blocks detected.</p>
            )}
          </GlassPanel>

          <GlassPanel className="p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-display uppercase text-white">
              <Trash2 className="h-4 w-4 text-[var(--accent-copper)]" /> Unreferenced Symbol Candidates ({dead?.dead_symbol_candidates.length ?? 0})
            </div>
            {(dead?.dead_symbol_candidates ?? []).slice(0, 12).map((d) => (
              <div key={d.node_key} className="rounded border border-white/10 bg-black/25 p-2.5 text-xs">
                <div className="font-mono text-white">{d.symbol_name}</div>
                <div className="font-mono text-[11px] text-[var(--text-muted)]">{d.file_path}:{d.start_line ?? 1}</div>
              </div>
            ))}
            {(!dead || dead.dead_symbol_candidates.length === 0) && (
              <p className="text-xs text-[var(--text-muted)]">No dead symbol candidates found.</p>
            )}
          </GlassPanel>

          <GlassPanel className="p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-display uppercase text-white">
              <History className="h-4 w-4 text-[var(--accent-blue)]" /> Index Versions ({versions?.versions.length ?? 0})
            </div>
            {(versions?.versions ?? []).map((v) => (
              <div key={v.version_id} className="rounded border border-white/10 bg-black/25 p-2.5 text-xs">
                <div className="flex justify-between font-mono text-white">
                  <span>v{v.version_id} · {v.branch}</span>
                  <span className="text-[var(--accent-blue)]">{v.status}</span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {v.processed_files} files · {v.chunks_created} chunks
                </div>
              </div>
            ))}
          </GlassPanel>
        </div>
      </div>
    </AppShell>
  );
}
