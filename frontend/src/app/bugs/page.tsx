"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bug, Play, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { RepoSelector } from "@/components/shared/repo-selector";
import { fetchBugs, fetchRepositories, scanBugs } from "@/lib/api";

export default function BugsPage() {
  const queryClient = useQueryClient();
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [severityFilter, setSeverityFilter] = useState("all");

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  useEffect(() => {
    if (selectedRepoId === null && repos.length > 0) {
      setSelectedRepoId(repos[0].id);
    }
  }, [repos, selectedRepoId]);

  const { data: bugs = [], isLoading } = useQuery({
    queryKey: ["bugs", selectedRepoId],
    queryFn: () => fetchBugs(selectedRepoId as number),
    enabled: selectedRepoId !== null,
  });

  const scanMutation = useMutation({
    mutationFn: () => scanBugs(selectedRepoId as number),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["bugs", selectedRepoId] });
      await queryClient.invalidateQueries({ queryKey: ["global-analytics"] });
    },
  });

  const filtered = bugs.filter(
    (b) => severityFilter === "all" || b.severity === severityFilter
  );

  return (
    <AppShell breadcrumb="Bug Detection" denseOverlay>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-zinc-100">
              Bug Detection Engine
            </h1>
            <p className="text-xs text-zinc-400">
              Deterministic static analysis over indexed AST symbols and control flow.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <RepoSelector
              repos={repos}
              selectedId={selectedRepoId}
              onChange={setSelectedRepoId}
            />
            <button
              type="button"
              disabled={selectedRepoId === null || scanMutation.isPending}
              onClick={() => scanMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {scanMutation.isPending ? "Scanning..." : "Run Bug Scan"}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {["all", "critical", "high", "medium", "low"].map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`rounded border px-2.5 py-1 text-[11px] capitalize transition-colors ${
                severityFilter === sev
                  ? "border-blue-500/40 bg-blue-500/15 text-blue-400"
                  : "border-[#262830] bg-[#16181d] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {sev}
            </button>
          ))}
        </div>

        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
          {isLoading ? (
            <p className="py-10 text-center text-xs text-zinc-400">
              Loading findings...
            </p>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center">
              <Bug className="mx-auto h-7 w-7 text-zinc-600 mb-2" />
              <p className="text-xs font-medium text-zinc-300">
                No bug findings recorded
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Ensure the repository is indexed, then click &ldquo;Run Bug Scan&rdquo;.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#262830]">
              {filtered.map((b) => (
                <div key={b.id} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-100">
                      #{b.id} · {b.title}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded border border-[#262830] bg-[#111216] px-2 py-0.5 font-mono text-[10px] text-emerald-400">
                        <ShieldCheck className="h-3 w-3" />
                        {b.verification_status}
                      </span>
                      <span className="rounded border border-[#262830] bg-[#111216] px-2 py-0.5 font-mono text-[10px] uppercase text-amber-400">
                        {b.severity}
                      </span>
                    </div>
                  </div>
                  <p className="font-mono text-[11px] text-blue-400">
                    {b.file_path}:{b.line_number} ({b.rule_id})
                  </p>
                  <p className="text-xs text-zinc-400">{b.description}</p>
                  {b.suggested_correction && (
                    <p className="text-[11px] text-zinc-300">
                      Suggestion: {b.suggested_correction}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
