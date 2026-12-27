"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GitPullRequest, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { RepoSelector } from "@/components/shared/repo-selector";
import {
  analyzePullRequest,
  fetchPullRequests,
  fetchRepositories,
  fetchStoredReviews,
} from "@/lib/api";

export default function CodeReviewsPage() {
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

  const { data: pulls = [] } = useQuery({
    queryKey: ["github-pulls", selectedRepoId],
    queryFn: () => fetchPullRequests(selectedRepoId as number),
    enabled: selectedRepoId !== null,
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ["stored-reviews", selectedRepoId],
    queryFn: () => fetchStoredReviews(selectedRepoId as number),
    enabled: selectedRepoId !== null,
  });

  const analyzeMutation = useMutation({
    mutationFn: (prNumber: number) =>
      analyzePullRequest(selectedRepoId as number, prNumber),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["stored-reviews", selectedRepoId],
      });
    },
  });

  return (
    <AppShell breadcrumb="Code Reviews" denseOverlay>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-zinc-100">
              AI Pull Request Reviewer
            </h1>
            <p className="text-xs text-zinc-400">
              Inspect GitHub pull requests for regression, quality, and security risks.
            </p>
          </div>
          <RepoSelector
            repos={repos}
            selectedId={selectedRepoId}
            onChange={setSelectedRepoId}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Open GitHub PRs */}
          <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
            <h2 className="border-b border-[#262830] pb-3 text-sm font-medium text-zinc-100">
              Open Pull Requests
            </h2>
            {pulls.length === 0 ? (
              <div className="py-10 text-center">
                <GitPullRequest className="mx-auto h-6 w-6 text-zinc-600 mb-2" />
                <p className="text-xs text-zinc-400">
                  No open pull requests found for this repository.
                </p>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-[#262830]">
                {pulls.map((pr) => (
                  <div
                    key={pr.number}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-200">
                        #{pr.number} · {pr.title}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        by @{pr.author_login}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={analyzeMutation.isPending}
                      onClick={() => analyzeMutation.mutate(pr.number)}
                      className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-500 shrink-0"
                    >
                      <Play className="h-3 w-3" />
                      Analyze
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Stored Review Reports */}
          <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
            <h2 className="border-b border-[#262830] pb-3 text-sm font-medium text-zinc-100">
              Review Reports
            </h2>
            {reviews.length === 0 ? (
              <p className="py-10 text-center text-xs text-zinc-500">
                No PR reviews generated yet.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-md border border-[#262830] bg-[#111216] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-100">
                        PR #{rev.pr_number}: {rev.pr_title}
                      </span>
                      <span className="rounded border border-[#262830] bg-[#16181d] px-2 py-0.5 font-mono text-[10px] uppercase text-blue-400">
                        risk: {rev.risk_level}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400">{rev.summary}</p>
                    {rev.findings.map((f, idx) => (
                      <div
                        key={idx}
                        className="rounded border border-[#262830] bg-[#16181d] p-2 text-[11px]"
                      >
                        <span className="font-mono text-blue-400">{f.file_path}</span>{" "}
                        · <span className="text-amber-400">{f.severity}</span> —{" "}
                        {f.message}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
