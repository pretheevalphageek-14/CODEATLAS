"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  Cpu,
  Flame,
  Loader2,
  Play,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { GlassPanel } from "@/components/ui/glass-panel";
import {
  fetchBehavioralOverview,
  fetchRepositories,
  traceBehavioralPath,
  type BehavioralTraceResponse,
} from "@/lib/api";
import { useUIStore } from "@/store/ui-store";

export function BehavioralIntelligencePanel() {
  const { selectedRepoId, setSelectedRepoId } = useUIStore();
  const [targetKey, setTargetKey] = useState("");
  const [direction, setDirection] = useState<"downstream" | "upstream">("downstream");
  const [traceResult, setTraceResult] = useState<BehavioralTraceResponse | null>(null);

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  const activeRepoId = selectedRepoId ?? repos[0]?.id ?? null;

  const { data: overview, isLoading } = useQuery({
    queryKey: ["behavioral-overview", activeRepoId],
    queryFn: () => fetchBehavioralOverview(activeRepoId!),
    enabled: activeRepoId !== null,
  });

  const traceMutation = useMutation({
    mutationFn: () => {
      const target = targetKey || overview?.traceable_targets[0] || "";
      return traceBehavioralPath(activeRepoId!, target, direction, 4);
    },
    onSuccess: (res) => setTraceResult(res),
  });

  const effectiveTarget = targetKey || overview?.traceable_targets[0] || "";

  return (
    <div className="space-y-4">
      <GlassPanel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[var(--accent-blue)]/10 text-[var(--accent-blue)]">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                Behavioral & Execution Intelligence
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Static call-chain tracing, concurrency detection, branching density & side-effect boundaries
              </p>
            </div>
          </div>

          <select
            aria-label="Select repository"
            value={activeRepoId ?? ""}
            onChange={(e) => {
              const next = Number(e.target.value);
              setSelectedRepoId(Number.isFinite(next) ? next : null);
              setTargetKey("");
              setTraceResult(null);
            }}
            className="rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-xs text-white focus:border-[var(--accent-blue)] focus:outline-none"
          >
            {repos.length === 0 && <option value="">No repositories connected</option>}
            {repos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.full_name}
              </option>
            ))}
          </select>
        </div>
      </GlassPanel>

      {!activeRepoId ? (
        <GlassPanel className="p-8 text-center text-xs text-[var(--text-muted)]">
          Connect and index a repository to inspect Behavioral & Execution Intelligence.
        </GlassPanel>
      ) : isLoading ? (
        <GlassPanel className="flex items-center justify-center gap-2 p-8 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Analyzing control-flow & Knowledge Graph paths...
        </GlassPanel>
      ) : !overview || overview.status === "needs_indexing" ? (
        <GlassPanel className="p-8 text-center">
          <Cpu className="mx-auto h-7 w-7 text-[var(--accent-copper)]" />
          <p className="mt-2 text-sm text-white">Repository Not Indexed</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {overview?.summary || "Index the repository first to extract symbols and call edges."}
          </p>
        </GlassPanel>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <GlassPanel className="p-4">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Symbols Analyzed
              </div>
              <div className="mt-1 font-display text-2xl text-white">
                {overview.total_symbols_analyzed}
              </div>
            </GlassPanel>
            <GlassPanel className="p-4">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Async / Concurrent
              </div>
              <div className="mt-1 font-display text-2xl text-[var(--accent-blue)]">
                {overview.async_symbol_count}
              </div>
            </GlassPanel>
            <GlassPanel className="p-4">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Side-Effect Boundaries
              </div>
              <div className="mt-1 font-display text-2xl text-[var(--accent-copper)]">
                {overview.side_effect_symbol_count}
              </div>
            </GlassPanel>
            <GlassPanel className="p-4">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Entry Flows
              </div>
              <div className="mt-1 font-display text-2xl text-white">
                {overview.entry_flows.length}
              </div>
            </GlassPanel>
          </div>

          <GlassPanel className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xs uppercase tracking-wider text-white">
                  Execution Path Tracer
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Walk Knowledge Graph CALLS & IMPORTS edges up to 4 hops
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Trace target"
                  value={effectiveTarget}
                  onChange={(e) => setTargetKey(e.target.value)}
                  className="max-w-xs rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-xs text-white"
                >
                  {overview.traceable_targets.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Trace direction"
                  value={direction}
                  onChange={(e) =>
                    setDirection(e.target.value as "downstream" | "upstream")
                  }
                  className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="downstream">Downstream Execution</option>
                  <option value="upstream">Upstream Callers</option>
                </select>
                <button
                  type="button"
                  disabled={!effectiveTarget || traceMutation.isPending}
                  onClick={() => traceMutation.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-blue)]/40 bg-[var(--accent-blue)]/20 px-3 py-1.5 text-xs text-white hover:bg-[var(--accent-blue)]/30 disabled:opacity-50"
                >
                  {traceMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  Trace Path
                </button>
              </div>
            </div>

            {traceResult && (
              <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-white/90">
                    Visited <span className="font-mono text-[var(--accent-blue)]">{traceResult.visited_nodes.length}</span> node(s) across{" "}
                    <span className="font-mono text-[var(--accent-blue)]">{traceResult.hops.length}</span> edge(s)
                  </span>
                  {traceResult.reached_side_effects.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {traceResult.reached_side_effects.map((ef) => (
                        <span
                          key={ef}
                          className="rounded bg-[var(--accent-copper)]/20 px-2 py-0.5 font-mono text-[10px] text-[var(--accent-copper)]"
                        >
                          {ef}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="space-y-1.5">
                  {traceResult.hops.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No {traceResult.direction} edges found from {traceResult.target_key}.
                    </p>
                  ) : (
                    traceResult.hops.slice(0, 20).map((hop, idx) => (
                      <div
                        key={`${hop.source_key}-${hop.target_key}-${idx}`}
                        className="flex flex-wrap items-center gap-2 rounded border border-white/10 bg-black/25 px-2.5 py-1.5 font-mono text-[11px] text-white/85"
                      >
                        <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-[var(--accent-blue)]">
                          hop {hop.depth}
                        </span>
                        <span>{hop.source_key}</span>
                        <ArrowRight className="h-3 w-3 text-[var(--accent-copper)]" />
                        <span>{hop.target_key}</span>
                        <span className="ml-auto text-[10px] text-[var(--text-muted)]">
                          {hop.edge_type}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </GlassPanel>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <GlassPanel className="p-4">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-[var(--accent-blue)]" />
                <h2 className="font-display text-xs uppercase tracking-wider text-white">
                  Entry-Point Execution Flows
                </h2>
              </div>
              <div className="mt-3 space-y-2">
                {overview.entry_flows.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No multi-hop flows detected yet.
                  </p>
                ) : (
                  overview.entry_flows.map((flow) => (
                    <div
                      key={flow.root_key}
                      className="rounded-lg border border-white/10 bg-black/25 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-white">{flow.root_label}</span>
                        <span className="text-[10px] text-[var(--accent-blue)]">
                          {flow.hop_count} hops {flow.contains_async ? "· async" : ""}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1 font-mono text-[10px] text-[var(--text-muted)]">
                        {flow.steps.map((s) => (
                          <span key={s} className="rounded bg-white/5 px-1.5 py-0.5">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </GlassPanel>

            <GlassPanel className="p-4">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-[var(--accent-copper)]" />
                <h2 className="font-display text-xs uppercase tracking-wider text-white">
                  Control-Flow & Side-Effect Hotspots
                </h2>
              </div>
              <div className="mt-3 space-y-2">
                {overview.complexity_hotspots.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No branching or side-effect hotspots detected.
                  </p>
                ) : (
                  overview.complexity_hotspots.map((hs, idx) => (
                    <div
                      key={`${hs.file_path}-${hs.symbol_name}-${idx}`}
                      className="rounded-lg border border-white/10 bg-black/25 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-white">
                          {hs.symbol_name}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--accent-copper)]">
                          branches: {hs.branch_score}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                        {hs.file_path}:{hs.start_line}-{hs.end_line}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {hs.is_async && (
                          <span className="rounded bg-[var(--accent-blue)]/20 px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-blue)]">
                            async
                          </span>
                        )}
                        {hs.side_effects.map((ef) => (
                          <span
                            key={ef}
                            className="rounded bg-[var(--accent-copper)]/20 px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-copper)]"
                          >
                            {ef}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </GlassPanel>
          </div>
        </>
      )}
    </div>
  );
}
