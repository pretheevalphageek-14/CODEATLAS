"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, Route } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { GlassPanel } from "@/components/ui/glass-panel";
import { fetchApiExplorer, fetchRepositories } from "@/lib/api";
import { useUIStore } from "@/store/ui-store";

export default function ApiExplorerPage() {
  const { selectedRepoId, setSelectedRepoId } = useUIStore();
  const { data: repos = [] } = useQuery({ queryKey: ["repositories"], queryFn: fetchRepositories });
  const repoId = selectedRepoId ?? repos[0]?.id ?? null;

  const { data } = useQuery({
    queryKey: ["api-explorer", repoId],
    queryFn: () => fetchApiExplorer(repoId!),
    enabled: repoId !== null,
  });

  const exportOpenApi = () => {
    if (!data?.openapi_spec) return;
    const blob = new Blob([JSON.stringify(data.openapi_spec, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `codeatlas-openapi-${repoId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell breadcrumb="API Explorer" denseOverlay>
      <div className="space-y-4">
        <GlassPanel className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Route className="h-5 w-5 text-[var(--accent-blue)]" />
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                API Explorer & OpenAPI
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Discovered HTTP endpoints, handlers, and generated OpenAPI 3.1 specification
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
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
            <button
              type="button"
              onClick={exportOpenApi}
              disabled={!data}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" /> Export OpenAPI
            </button>
          </div>
        </GlassPanel>

        <GlassPanel className="p-4 space-y-2">
          {!data || data.endpoints.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              No endpoints discovered yet. Run Deep Analysis in Reverse Engineering Studio first.
            </p>
          ) : (
            data.endpoints.map((ep, idx) => (
              <div key={idx} className="rounded-lg border border-white/10 bg-black/25 p-3 flex items-center justify-between gap-2 text-xs">
                <span className="font-mono text-white">
                  <span className="mr-2 rounded bg-[var(--accent-blue)]/20 px-1.5 py-0.5 text-[10px] text-[var(--accent-blue)]">{ep.method}</span>
                  {ep.path}
                </span>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {ep.handler} · {ep.file_path}:{ep.line_number}
                </span>
              </div>
            ))
          )}
        </GlassPanel>
      </div>
    </AppShell>
  );
}
