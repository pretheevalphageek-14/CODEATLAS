"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { RepoSelector } from "@/components/shared/repo-selector";
import {
  fetchRepositories,
  fetchSecurityCenterOverview,
  fetchSecurityFindings,
  scanSecurity,
} from "@/lib/api";

export default function SecurityPage() {
  const queryClient = useQueryClient();
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  useEffect(() => {
    if (selectedRepoId === null && repos.length > 0) {
      setSelectedRepoId(repos[0].id);
    }
  }, [repos, selectedRepoId]);

  const { data: findings = [], isLoading } = useQuery({
    queryKey: ["security-findings", selectedRepoId],
    queryFn: () => fetchSecurityFindings(selectedRepoId as number),
    enabled: selectedRepoId !== null,
  });

  const { data: overview } = useQuery({
    queryKey: ["security-overview", selectedRepoId],
    queryFn: () => fetchSecurityCenterOverview(selectedRepoId as number),
    enabled: selectedRepoId !== null,
  });

  const scanMutation = useMutation({
    mutationFn: () => scanSecurity(selectedRepoId as number),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["security-findings", selectedRepoId],
      });
      await queryClient.invalidateQueries({
        queryKey: ["security-overview", selectedRepoId],
      });
      await queryClient.invalidateQueries({ queryKey: ["global-analytics"] });
    },
  });

  return (
    <AppShell breadcrumb="Security Intelligence" denseOverlay>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-zinc-100">
              Security Intelligence
            </h1>
            <p className="text-xs text-zinc-400">
              Static secret detection and OWASP-oriented insecure pattern scanning (no host code execution).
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
              {scanMutation.isPending ? "Scanning..." : "Run Security Scan"}
            </button>
          </div>
        </div>

        {overview && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
              <p className="text-[11px] uppercase text-zinc-400">Total Findings</p>
              <p className="mt-1 text-xl font-semibold text-zinc-100">
                {overview.total_findings}
              </p>
            </div>
            <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
              <p className="text-[11px] uppercase text-zinc-400">External Dependencies</p>
              <p className="mt-1 text-xl font-semibold text-blue-400">
                {overview.external_dependency_count}
              </p>
            </div>
            <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
              <p className="text-[11px] uppercase text-zinc-400">Exposed Attack Surface Files</p>
              <p className="mt-1 text-xl font-semibold text-rose-400">
                {overview.attack_surface.length}
              </p>
            </div>
          </div>
        )}

        {overview && overview.attack_surface.length > 0 && (
          <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5 space-y-2.5">
            <h2 className="text-sm font-medium text-zinc-100">
              Knowledge Graph Attack-Surface Exposure
            </h2>
            <div className="space-y-2">
              {overview.attack_surface.map((item) => (
                <div
                  key={item.vulnerable_file}
                  className="rounded border border-[#262830] bg-[#111216] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-blue-400">{item.vulnerable_file}</span>
                    <span className="font-mono text-[10px] uppercase text-rose-400">
                      {item.highest_severity} · {item.finding_count} finding(s)
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-400">
                    Upstream callers:{" "}
                    <span className="font-mono text-zinc-200">
                      {item.upstream_callers.length
                        ? item.upstream_callers.join(", ")
                        : "None detected in Knowledge Graph"}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
          {isLoading ? (
            <p className="py-10 text-center text-xs text-zinc-400">
              Loading security findings...
            </p>
          ) : findings.length === 0 ? (
            <div className="py-12 text-center">
              <ShieldAlert className="mx-auto h-7 w-7 text-zinc-600 mb-2" />
              <p className="text-xs font-medium text-zinc-300">
                No security findings recorded
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Index a repository and click &ldquo;Run Security Scan&rdquo; to inspect findings.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#262830]">
              {findings.map((f) => (
                <div key={f.id} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-100">
                      {f.title}
                    </span>
                    <span className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] uppercase text-rose-400">
                      {f.severity} · {f.category}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-blue-400">
                    {f.file_path}:{f.line_number}
                  </p>
                  <p className="text-xs text-zinc-400">{f.description}</p>
                  <p className="text-[11px] text-zinc-300">
                    Remediation: {f.remediation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
