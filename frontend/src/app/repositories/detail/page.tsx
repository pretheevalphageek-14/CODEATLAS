"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Boxes,
  Code2,
  Cpu,
  ExternalLink,
  FileCode2,
  FolderTree,
  GitBranch,
  GitCommit,
  GitFork,
  Network,
  Play,
  RefreshCw,
  Square,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import {
  cancelIndexingJob,
  fetchBranches,
  fetchCodeChunks,
  fetchCommits,
  fetchFileDependencies,
  fetchGitHubIntegrationStatus,
  fetchLanguages,
  fetchManifestPreview,
  fetchRepository,
  fetchRepositoryIntelligence,
  selectBranch,
  startRepositoryIndexing,
  syncGitHubBranches,
  updateRepositoryExclusions,
} from "@/lib/api";

function RepositoryDetailContent() {
  const searchParams = useSearchParams();
  const repoId = searchParams.get("id") || "";
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"commits" | "chunks" | "dependencies">(
    "commits"
  );
  const [exclusionsInput, setExclusionsInput] = useState<string | null>(null);

  const { data: repo, isLoading, isError, error } = useQuery({
    queryKey: ["repository", repoId],
    queryFn: () => fetchRepository(repoId),
    enabled: Boolean(repoId),
  });

  const { data: intelligence } = useQuery({
    queryKey: ["repository-intelligence", repoId],
    queryFn: () => fetchRepositoryIntelligence(repoId),
    enabled: Boolean(repo),
    refetchInterval: (query) => {
      const status = query.state.data?.latest_job?.status;
      return status === "queued" || status === "running" ? 1500 : false;
    },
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

  const { data: chunks = [] } = useQuery({
    queryKey: ["repository-chunks", repoId],
    queryFn: () => fetchCodeChunks(repoId),
    enabled: Boolean(repo && activeTab === "chunks"),
  });

  const { data: dependencies = [] } = useQuery({
    queryKey: ["repository-dependencies", repoId],
    queryFn: () => fetchFileDependencies(repoId),
    enabled: Boolean(repo && activeTab === "dependencies"),
  });

  const branchMutation = useMutation({
    mutationFn: (branch: string) => selectBranch(repoId, branch),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["repository", repoId] });
      await queryClient.invalidateQueries({ queryKey: ["repositories"] });
    },
  });

  const indexMutation = useMutation({
    mutationFn: (incremental: boolean) =>
      startRepositoryIndexing(repoId, incremental),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["repository-intelligence", repoId],
      });
      await queryClient.invalidateQueries({ queryKey: ["indexing-overview"] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (jobId: number) => cancelIndexingJob(repoId, jobId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["repository-intelligence", repoId],
      });
    },
  });

  const { data: manifestPreview } = useQuery({
    queryKey: ["manifest-preview", repoId, repo?.selected_branch],
    queryFn: () => fetchManifestPreview(repoId, repo?.selected_branch),
    enabled: Boolean(repo),
  });

  const exclusionsMutation = useMutation({
    mutationFn: (dirs: string[]) => updateRepositoryExclusions(repoId, dirs),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["repository", repoId] });
      await queryClient.invalidateQueries({ queryKey: ["manifest-preview", repoId] });
    },
  });

  const { data: githubStatus } = useQuery({
    queryKey: ["github-integration-status", repoId],
    queryFn: () => fetchGitHubIntegrationStatus(repoId),
    enabled: Boolean(repo),
  });

  const syncBranchesMutation = useMutation({
    mutationFn: () => syncGitHubBranches(repoId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["repository-branches", repoId] });
      await queryClient.invalidateQueries({ queryKey: ["github-integration-status", repoId] });
    },
  });

  const totalBytes = Object.values(languagesData?.languages || {}).reduce(
    (sum, n) => sum + n,
    0
  );

  const latestJob = intelligence?.latest_job;
  const isIndexing =
    latestJob?.status === "queued" || latestJob?.status === "running";
  const progressPct =
    latestJob && latestJob.total_files > 0
      ? Math.round((latestJob.processed_files / latestJob.total_files) * 100)
      : 0;

  return (
    <AppShell breadcrumb={repo ? repo.full_name : "Repository"}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/repositories"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Repositories
          </Link>

          {repo && (
            <div className="flex flex-wrap items-center gap-2">
              {isIndexing && latestJob ? (
                <button
                  type="button"
                  onClick={() => cancelMutation.mutate(latestJob.id)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors"
                >
                  <Square className="h-3 w-3" />
                  Cancel Indexing
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => indexMutation.mutate(true)}
                    disabled={indexMutation.isPending}
                    className="inline-flex items-center gap-1.5 rounded-md bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 transition-colors disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {intelligence?.indexed_files ? "Incremental Index" : "Index Repository"}
                  </button>
                  {intelligence && intelligence.indexed_files > 0 && (
                    <button
                      type="button"
                      onClick={() => indexMutation.mutate(false)}
                      disabled={indexMutation.isPending}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#262830] bg-[#16181d] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Full Re-index
                    </button>
                  )}
                </>
              )}
              <Link
                href={`/repositories/files?id=${repo.id}`}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors"
              >
                <FolderTree className="h-3.5 w-3.5" />
                Source Explorer
              </Link>
              <Link
                href={`/repositories/architecture?id=${repo.id}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#262830] bg-[#16181d] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-700"
              >
                <Network className="h-3.5 w-3.5" />
                Architecture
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

        {!repoId ? (
          <div className="rounded-lg border border-[#262830] bg-[#16181d] p-6 text-xs text-zinc-400">
            No repository ID specified.
          </div>
        ) : isLoading ? (
          <div className="rounded-lg border border-[#262830] bg-[#16181d] p-6 text-xs text-zinc-400">
            Loading repository details...
          </div>
        ) : isError ? (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-6 text-xs text-rose-300">
            {error instanceof Error ? error.message : "Failed to load repository."}
          </div>
        ) : repo ? (
          <>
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

              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#262830] pt-4 sm:grid-cols-3">
                <div className="flex items-center gap-2.5 rounded-md border border-[#262830] bg-[#111216] px-3 py-2">
                  <FileCode2 className="h-4 w-4 text-blue-400" />
                  <div>
                    <p className="text-[11px] text-zinc-500">Indexed Files</p>
                    <p className="text-sm font-semibold text-zinc-100">
                      {intelligence?.indexed_files ?? 0}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-md border border-[#262830] bg-[#111216] px-3 py-2">
                  <Cpu className="h-4 w-4 text-violet-400" />
                  <div>
                    <p className="text-[11px] text-zinc-500">AST Semantic Chunks</p>
                    <p className="text-sm font-semibold text-zinc-100">
                      {intelligence?.total_chunks ?? 0}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-md border border-[#262830] bg-[#111216] px-3 py-2">
                  <Boxes className="h-4 w-4 text-emerald-400" />
                  <div>
                    <p className="text-[11px] text-zinc-500">Extracted Dependencies</p>
                    <p className="text-sm font-semibold text-zinc-100">
                      {intelligence?.total_dependencies ?? 0}
                    </p>
                  </div>
                </div>
              </div>

              {latestJob && (
                <div className="mt-3 rounded-md border border-[#262830] bg-[#111216] p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-300">
                      Latest Indexing Job #{latestJob.id} ·{" "}
                      <span className="font-mono text-blue-400 uppercase">
                        {latestJob.status}
                      </span>
                    </span>
                    <span className="font-mono text-zinc-400">
                      {latestJob.processed_files}/{latestJob.total_files} files ({progressPct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-blue-500 transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  {latestJob.error_message && (
                    <p className="mt-2 text-[11px] text-rose-400">
                      Error: {latestJob.error_message}
                    </p>
                  )}
                </div>
              )}

              {/* Ingestion Manifest & Exclusions */}
              <div className="mt-3 flex flex-col gap-2 rounded-md border border-[#262830] bg-[#111216] p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-[11px] text-zinc-400">
                  {manifestPreview ? (
                    <span>
                      Ingestion Manifest: <strong className="text-zinc-200">{manifestPreview.total_indexable}</strong> indexable ({manifestPreview.added} new, {manifestPreview.modified} modified, {manifestPreview.unchanged} unchanged)
                    </span>
                  ) : (
                    <span>Checking ingestion manifest...</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={exclusionsInput ?? repo.excluded_dirs ?? ""}
                    onChange={(e) => setExclusionsInput(e.target.value)}
                    placeholder="Excluded dirs (e.g. docs,tests)"
                    className="h-7 w-48 rounded border border-[#262830] bg-[#16181d] px-2 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={exclusionsMutation.isPending}
                    onClick={() =>
                      exclusionsMutation.mutate(
                        (exclusionsInput ?? repo.excluded_dirs ?? "")
                          .split(",")
                          .map((x) => x.trim())
                          .filter(Boolean)
                      )
                    }
                    className="h-7 rounded border border-[#262830] bg-[#16181d] px-2.5 text-[11px] text-zinc-200 hover:border-blue-500/40"
                  >
                    Save Exclusions
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2 rounded-lg border border-[#262830] bg-[#16181d] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262830] pb-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab("commits")}
                      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        activeTab === "commits"
                          ? "bg-blue-500/15 text-blue-400"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      <GitCommit className="h-3.5 w-3.5" />
                      Commits
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("chunks")}
                      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        activeTab === "chunks"
                          ? "bg-violet-500/15 text-violet-400"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      <Cpu className="h-3.5 w-3.5" />
                      AST Symbols ({intelligence?.total_chunks ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("dependencies")}
                      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        activeTab === "dependencies"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      <Boxes className="h-3.5 w-3.5" />
                      Dependencies ({intelligence?.total_dependencies ?? 0})
                    </button>
                  </div>
                </div>

                {activeTab === "commits" ? (
                  commitsLoading ? (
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
                  )
                ) : activeTab === "chunks" ? (
                  chunks.length === 0 ? (
                    <p className="py-8 text-center text-xs text-zinc-500">
                      No AST chunks extracted yet. Click &ldquo;Index Repository&rdquo; above.
                    </p>
                  ) : (
                    <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-[#262830]">
                      {chunks.map((chunk) => (
                        <div key={chunk.id} className="py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-medium text-violet-400">
                              {chunk.symbol_name}
                            </span>
                            <span className="rounded border border-[#262830] bg-[#111216] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                              {chunk.symbol_type} · L{chunk.start_line}–{chunk.end_line}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">
                            {chunk.file_path}
                          </p>
                        </div>
                      ))}
                    </div>
                  )
                ) : dependencies.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    No import dependencies extracted yet. Click &ldquo;Index Repository&rdquo; above.
                  </p>
                ) : (
                  <div className="mt-3 max-h-96 overflow-y-auto divide-y divide-[#262830]">
                    {dependencies.map((dep) => (
                      <div
                        key={dep.id}
                        className="flex items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-mono text-[11px] text-zinc-300">
                            {dep.source_path}
                          </p>
                          <p className="truncate font-mono text-[11px] text-blue-400">
                            → {dep.target_module}
                          </p>
                        </div>
                        <span className="rounded border border-[#262830] bg-[#111216] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 shrink-0">
                          {dep.is_internal ? "internal" : "external"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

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

            {githubStatus && (
              <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-medium text-zinc-100">
                      GitHub Integration & Sync Diagnostics
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Source: {githubStatus.source_type} · Branch: {githubStatus.selected_branch} · Cached branches: {githubStatus.cached_branches_count} · PR reviews: {githubStatus.pr_reviews_count}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-[#262830] bg-[#111216] px-2 py-1 text-[11px] text-zinc-300">
                      Token: {githubStatus.github_token_connected ? "Connected" : "Public / Unauthenticated"}
                    </span>
                    <span className="rounded border border-[#262830] bg-[#111216] px-2 py-1 text-[11px] text-zinc-300">
                      Webhook: {githubStatus.webhook_secret_configured ? "Configured" : "Not set"}
                    </span>
                    {githubStatus.source_type === "github" && (
                      <button
                        type="button"
                        disabled={syncBranchesMutation.isPending}
                        onClick={() => syncBranchesMutation.mutate()}
                        className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3 w-3" />
                        {syncBranchesMutation.isPending ? "Syncing..." : "Sync Branches"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>
    </AppShell>
  );
}

export default function RepositoryDetailPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-zinc-400">Loading...</div>}>
      <RepositoryDetailContent />
    </Suspense>
  );
}
