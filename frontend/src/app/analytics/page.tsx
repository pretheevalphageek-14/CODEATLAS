"use client";

import { useQuery } from "@tanstack/react-query";
import { BarChart3, HeartPulse } from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { RepoSelector } from "@/components/shared/repo-selector";
import { fetchRepositories, fetchRepositoryAnalytics } from "@/lib/api";

export default function AnalyticsPage() {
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

  const { data: analytics, isLoading } = useQuery({
    queryKey: ["repo-analytics", selectedRepoId],
    queryFn: () => fetchRepositoryAnalytics(selectedRepoId as number),
    enabled: selectedRepoId !== null,
  });

  return (
    <AppShell breadcrumb="Analytics" denseOverlay>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-zinc-100">
              Developer Analytics
            </h1>
            <p className="text-xs text-zinc-400">
              Transparent repository health score, complexity indicators, and issue breakdown.
            </p>
          </div>
          <RepoSelector
            repos={repos}
            selectedId={selectedRepoId}
            onChange={setSelectedRepoId}
          />
        </div>

        {isLoading ? (
          <div className="rounded-lg border border-[#262830] bg-[#16181d] p-6 text-xs text-zinc-400">
            Calculating analytics...
          </div>
        ) : !analytics ? (
          <div className="rounded-lg border border-[#262830] bg-[#16181d] p-12 text-center">
            <BarChart3 className="mx-auto h-7 w-7 text-zinc-600 mb-2" />
            <p className="text-xs text-zinc-400">
              Connect and index a repository to view analytics.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Health Score</span>
                  <HeartPulse className="h-4 w-4 text-emerald-400" />
                </div>
                <p className="mt-2 text-2xl font-semibold text-zinc-100">
                  {analytics.health_score !== null ? `${analytics.health_score}%` : "N/A"}
                </p>
              </div>
              <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
                <span className="text-xs text-zinc-400">Indexed Lines</span>
                <p className="mt-2 text-2xl font-semibold text-zinc-100">
                  {analytics.total_lines}
                </p>
              </div>
              <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
                <span className="text-xs text-zinc-400">Avg Lines / Symbol</span>
                <p className="mt-2 text-2xl font-semibold text-zinc-100">
                  {analytics.avg_lines_per_symbol}
                </p>
              </div>
              <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
                <span className="text-xs text-zinc-400">Circular Dependencies</span>
                <p className="mt-2 text-2xl font-semibold text-zinc-100">
                  {analytics.circular_dependencies_count}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
              <p className="text-[11px] font-medium text-zinc-400">
                Transparent Health Formula
              </p>
              <p className="mt-1 font-mono text-xs text-blue-400">
                {analytics.health_formula}
              </p>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
