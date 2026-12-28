"use client";

import { useQuery } from "@tanstack/react-query";
import { GitCompare } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { GlassPanel } from "@/components/ui/glass-panel";
import { compareRepositories, fetchRepositories } from "@/lib/api";

export default function ProjectComparisonPage() {
  const { data: repos = [] } = useQuery({ queryKey: ["repositories"], queryFn: fetchRepositories });
  const [repoA, setRepoA] = useState<number | null>(null);
  const [repoB, setRepoB] = useState<number | null>(null);

  const aId = repoA ?? repos[0]?.id ?? null;
  const bId = repoB ?? repos[1]?.id ?? repos[0]?.id ?? null;

  const { data } = useQuery({
    queryKey: ["compare-repos", aId, bId],
    queryFn: () => compareRepositories(aId!, bId!),
    enabled: aId !== null && bId !== null,
  });

  return (
    <AppShell breadcrumb="Project Comparison" denseOverlay>
      <div className="space-y-4">
        <GlassPanel className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <GitCompare className="h-5 w-5 text-[var(--accent-blue)]" />
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                Cross-Repository Comparison
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Compare architecture size, Knowledge Graph density, and health metrics side-by-side
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Repository A"
              value={aId ?? ""}
              onChange={(e) => setRepoA(Number(e.target.value) || null)}
              className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-white"
            >
              {repos.map((r) => (
                <option key={r.id} value={r.id}>{r.full_name}</option>
              ))}
            </select>
            <span className="text-xs text-zinc-400">vs</span>
            <select
              aria-label="Repository B"
              value={bId ?? ""}
              onChange={(e) => setRepoB(Number(e.target.value) || null)}
              className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-white"
            >
              {repos.map((r) => (
                <option key={r.id} value={r.id}>{r.full_name}</option>
              ))}
            </select>
          </div>
        </GlassPanel>

        {data && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[data.repository_a, data.repository_b].map((side, idx) => (
              <GlassPanel key={idx} className="p-4 space-y-2 text-xs">
                <div className="font-display text-sm text-white">{String(side.full_name)}</div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded border border-white/10 bg-black/25 p-2">Files: <span className="font-mono text-[var(--accent-blue)]">{String(side.indexed_files)}</span></div>
                  <div className="rounded border border-white/10 bg-black/25 p-2">Lines: <span className="font-mono text-[var(--accent-blue)]">{String(side.total_lines)}</span></div>
                  <div className="rounded border border-white/10 bg-black/25 p-2">KG Nodes: <span className="font-mono text-white">{String(side.kg_nodes)}</span></div>
                  <div className="rounded border border-white/10 bg-black/25 p-2">KG Edges: <span className="font-mono text-white">{String(side.kg_edges)}</span></div>
                </div>
              </GlassPanel>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
