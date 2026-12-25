"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Code2,
  ExternalLink,
  FolderTree,
  GitBranch,
  GitCommit,
  GitFork,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import {
  fetchBranches,
  fetchCommits,
  fetchLanguages,
  fetchRepository,
  selectBranch,
} from "@/lib/api";

export default function RepositoryOverviewPage() {
  const params = useParams<{ id: string }>();
  const repoId = params.id;
  const queryClient = useQueryClient();

  const { data: repo, isLoading, isError, error } = useQuery({
    queryKey: ["repository", repoId],
    queryFn: () => fetchRepository(repoId),
  });

  const { data: branches = [] } = useQuery({
    queryKey: ["repository-branches", repoId],
    queryFn: () => fetchBranches(repoId),
    enabled: Boolean(repo),
  });

  const { data: commits = [], isLoading: commitsLoading } = useQuery({
    queryKey: ["repository-commits", repoId, repo?.selected_branch],
    queryFn: () => fetchCommits(repoId, repo?.selected_branch),
    enabled: Boolean(repo),
  });

  const { data: languagesData } = useQuery({
    queryKey: ["repository-languages", repoId],
    queryFn: () => fetchLanguages(repoId),
    enabled: Boolean(repo),
  });

  const branchMutation = useMutation({
    mutationFn: (branch: string) => selectBranch(repoId, branch),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["repository", repoId] });
      await queryClient.invalidateQueries({ queryKey: ["repositories"] });
    },
  });

  const totalBytes = Object.values(languagesData?.languages || {}).reduce(
    (sum, n) => sum + n,
    0
  );

  return (
    <AppShell breadcrumb={repo ? repo.full_name : "Repository"}>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/repositories"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Repositories
          </Link>

          {repo && (
            <div className="flex items-center gap-2">
              <Link
                href={`/repositories/${repo.id}/files`}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors"
              >
                <FolderTree className="h-3.5 w-3.5" />
                Source Explorer
              </Link>
              <a
                href={repo.html_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#262830] bg-[#16181d] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-700"
              >
                GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="rounded-lg border border-[#262830] bg-[#16181d] p-6 text-xs text-zinc-400">
            Loading repository details...
          </div>
        ) : isError ? (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-6 text-xs text-rose-300">
            {error instanceof Error ? error.message : "Failed to load repository."}
          </div>
        ) : repo ? (
          <>
            {/* Metadata Header Card */}
            <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <h1 className="text-lg font-semibold text-zinc-100">
                    {repo.full_name}
                  </h1>
                  <p className="mt-1 text-xs text-zinc-400">
                    {repo.description || "No repository description."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                  <div className="flex items-center gap-1.5 rounded-md border border-[#262830] bg-[#111216] px-2.5 py-1.5">
                    <GitBranch className="h-3.5 w-3.5 text-blue-400" />
                    <select
                      aria-label="Active branch"
                      value={repo.selected_branch}
                      onChange={(e) => branchMutation.mutate(e.target.value)}
                      className="bg-transparent text-xs text-zinc-200 focus:outline-none"
                    >
                      {branches.length > 0 ? (
                        branches.map((b) => (
                          <option key={b.name} value={b.name} className="bg-[#16181d]">
                            {b.name}
                          </option>
                        ))
                      ) : (
                        <option value={repo.selected_branch} className="bg-[#16181d]">
                          {repo.selected_branch}
                        </option>
                      )}
                    </select>
                  </div>

                  <span className="inline-flex items-center gap-1 rounded-md border border-[#262830] bg-[#111216] px-2.5 py-1.5">
                    <Star className="h-3.5 w-3.5 text-amber-400" />
                    {repo.stars_count}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#262830] bg-[#111216] px-2.5 py-1.5">
                    <GitFork className="h-3.5 w-3.5 text-zinc-400" />
                    {repo.forks_count}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Commits */}
              <div className="lg:col-span-2 rounded-lg border border-[#262830] bg-[#16181d] p-5">
                <div className="flex items-center justify-between border-b border-[#262830] pb-3">
                  <div className="flex items-center gap-2">
                    <GitCommit className="h-4 w-4 text-blue-400" />
                    <h2 className="text-sm font-medium text-zinc-100">
                      Recent Commits ({repo.selected_branch})
                    </h2>
                  </div>
                </div>

                {commitsLoading ? (
                  <p className="py-8 text-center text-xs text-zinc-400">
                    Fetching commits from GitHub...
                  </p>
                ) : commits.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    No commits found on this branch.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-[#262830]">
                    {commits.map((c) => (
                      <div
                        key={c.sha}
                        className="flex items-start justify-between gap-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-zinc-200">
                            {c.message}
                          </p>
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            {c.author_login ? `@${c.author_login}` : c.author_name} ·{" "}
                            {new Date(c.committed_at).toLocaleDateString()}
                          </p>
                        </div>
                        <a
                          href={c.html_url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded border border-[#262830] bg-[#111216] px-2 py-0.5 font-mono text-[11px] text-blue-400 hover:border-blue-500/40 shrink-0"
                        >
                          {c.sha.slice(0, 7)}
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Languages */}
              <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
                <div className="flex items-center gap-2 border-b border-[#262830] pb-3">
                  <Code2 className="h-4 w-4 text-violet-400" />
                  <h2 className="text-sm font-medium text-zinc-100">
                    Languages
                  </h2>
                </div>

                {totalBytes === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    No language statistics available.
                  </p>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {Object.entries(languagesData?.languages || {})
                      .slice(0, 8)
                      .map(([lang, bytes]) => {
                        const pct = ((bytes / totalBytes) * 100).toFixed(1);
                        return (
                          <div key={lang} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-zinc-300">{lang}</span>
                              <span className="font-mono text-[11px] text-zinc-500">
                                {pct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[#111216] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-blue-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
