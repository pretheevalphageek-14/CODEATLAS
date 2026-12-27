"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ExternalLink,
  FolderGit2,
  FolderOpen,
  GitBranch,
  Lock,
  Plus,
  Star,
  Trash2,
  Unlock,
} from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AppShell } from "@/components/layout/app-shell";
import {
  connectRepository,
  deleteRepository,
  fetchAuthStatus,
  fetchGitHubRemoteRepos,
  fetchRepositories,
  openLocalProject,
} from "@/lib/api";
import { isTauriRuntime, pickLocalFolder } from "@/lib/desktop";

export default function RepositoriesPage() {
  const queryClient = useQueryClient();
  const [repoInput, setRepoInput] = useState("");
  const [localPath, setLocalPath] = useState("");
  const [exclusions, setExclusions] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: auth } = useQuery({
    queryKey: ["auth-status"],
    queryFn: fetchAuthStatus,
  });

  const { data: repos = [], isLoading: reposLoading } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  const { data: githubRepos = [] } = useQuery({
    queryKey: ["github-remote-repos"],
    queryFn: fetchGitHubRemoteRepos,
    enabled: Boolean(auth?.authenticated),
  });

  const connectMutation = useMutation({
    mutationFn: (repository: string) => connectRepository(repository),
    onSuccess: async () => {
      setRepoInput("");
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ["repositories"] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Failed to connect repository");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (repoId: number) => deleteRepository(repoId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["repositories"] });
    },
  });

  const localMutation = useMutation({
    mutationFn: ({ path, excluded }: { path: string; excluded: string[] }) =>
      openLocalProject(path, excluded),
    onSuccess: async () => {
      setLocalPath("");
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ["repositories"] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Failed to open local folder");
    },
  });

  const handleBrowseFolder = async () => {
    if (!isTauriRuntime()) return;
    const picked = await pickLocalFolder();
    if (picked) {
      const excluded = exclusions
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      localMutation.mutate({ path: picked, excluded });
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!repoInput.trim()) return;
    connectMutation.mutate(repoInput.trim());
  };

  return (
    <AppShell breadcrumb="Repositories" denseOverlay>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
              Repositories
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Connect public or private GitHub repositories to explore branches, source files, and commits.
            </p>
          </div>
          {!auth?.authenticated && (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#262830] bg-[#16181d] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-700 transition-colors"
            >
              <GitBranch className="h-3.5 w-3.5" />
              Sign in with GitHub
            </Link>
          )}
        </div>

        {/* Connect Repository Form */}
        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
          <h2 className="text-sm font-medium text-zinc-100">
            Connect GitHub Repository
          </h2>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Enter <code className="font-mono text-zinc-400">owner/repo</code> or a full GitHub repository URL.
          </p>

          <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={repoInput}
              onChange={(e) => setRepoInput(e.target.value)}
              placeholder="e.g. pretheevalphageek-14/CODEATLAS or https://github.com/vercel/next.js"
              className="h-9 flex-1 rounded-md border border-[#262830] bg-[#111216] px-3 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-blue-500/50 focus:outline-none"
            />
            <button
              type="submit"
              disabled={connectMutation.isPending || !repoInput.trim()}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-500 transition-colors disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {connectMutation.isPending ? "Connecting..." : "Connect Repository"}
            </button>
          </form>

          {errorMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Open Local Project */}
        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Open Local Project Folder
              </h2>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Scan and index a local repository safely on disk without uploading source code.
              </p>
            </div>
            {isTauriRuntime() && (
              <button
                type="button"
                onClick={handleBrowseFolder}
                disabled={localMutation.isPending}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-violet-600 px-3 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Browse Folder
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={localPath}
              onChange={(e) => setLocalPath(e.target.value)}
              placeholder="Local path (e.g. X:\AMRITA\Project\my-repo)"
              className="h-9 flex-1 rounded-md border border-[#262830] bg-[#111216] px-3 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-blue-500/50 focus:outline-none"
            />
            <input
              type="text"
              value={exclusions}
              onChange={(e) => setExclusions(e.target.value)}
              placeholder="Extra excluded dirs (comma-separated)"
              className="h-9 sm:w-64 rounded-md border border-[#262830] bg-[#111216] px-3 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-blue-500/50 focus:outline-none"
            />
            <button
              type="button"
              disabled={!localPath.trim() || localMutation.isPending}
              onClick={() =>
                localMutation.mutate({
                  path: localPath.trim(),
                  excluded: exclusions
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                })
              }
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-[#262830] bg-[#111216] px-4 text-xs font-medium text-zinc-200 hover:border-zinc-700 disabled:opacity-50"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Open Path
            </button>
          </div>
        </div>

        {/* Connected Repositories List */}
        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
          <div className="flex items-center justify-between border-b border-[#262830] pb-3">
            <h2 className="text-sm font-medium text-zinc-100">
              Connected Repositories
            </h2>
            <span className="text-[11px] font-mono text-zinc-500">
              {repos.length} connected
            </span>
          </div>

          {reposLoading ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              Loading repositories...
            </div>
          ) : repos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <FolderGit2 className="h-7 w-7 text-zinc-600 mb-2.5" />
              <p className="text-xs font-medium text-zinc-300">
                No repositories connected yet
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Connect any public repository above or sign in with GitHub to import private repositories.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {repos.map((repo) => (
                <div
                  key={repo.id}
                  className="flex flex-col justify-between rounded-md border border-[#262830] bg-[#111216] p-4 hover:border-[#323540] transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/repositories/detail?id=${repo.id}`}
                        className="text-sm font-semibold text-blue-400 hover:underline truncate"
                      >
                        {repo.full_name}
                      </Link>
                      <span className="inline-flex items-center gap-1 rounded border border-[#262830] bg-[#16181d] px-1.5 py-0.5 text-[10px] font-mono text-zinc-400 shrink-0">
                        {repo.is_private ? (
                          <>
                            <Lock className="h-2.5 w-2.5" /> Private
                          </>
                        ) : (
                          <>
                            <Unlock className="h-2.5 w-2.5" /> Public
                          </>
                        )}
                      </span>
                    </div>

                    <p className="mt-1.5 line-clamp-2 text-xs text-zinc-400">
                      {repo.description || "No description provided."}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#262830] pt-3 text-[11px] text-zinc-400">
                    <div className="flex items-center gap-3">
                      {repo.primary_language && (
                        <span className="font-mono text-zinc-300">
                          {repo.primary_language}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <GitBranch className="h-3 w-3 text-zinc-500" />
                        {repo.selected_branch}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3 w-3 text-zinc-500" />
                        {repo.stars_count}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/repositories/files?id=${repo.id}`}
                        className="rounded border border-[#262830] bg-[#16181d] px-2 py-1 text-[11px] text-zinc-200 hover:border-blue-500/40 hover:text-blue-400 transition-colors"
                      >
                        Explorer
                      </Link>
                      <a
                        href={repo.html_url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Open on GitHub"
                        className="rounded border border-[#262830] bg-[#16181d] p-1 text-zinc-400 hover:text-zinc-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(repo.id)}
                        aria-label={`Remove ${repo.full_name}`}
                        className="rounded border border-[#262830] bg-[#16181d] p-1 text-zinc-400 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Authenticated GitHub Account Repositories */}
        {auth?.authenticated && githubRepos.length > 0 && (
          <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
            <div className="flex items-center justify-between border-b border-[#262830] pb-3">
              <h2 className="text-sm font-medium text-zinc-100">
                Your GitHub Repositories
              </h2>
              <span className="text-[11px] font-mono text-zinc-500">
                {githubRepos.length} fetched
              </span>
            </div>
            <div className="mt-3 divide-y divide-[#262830]">
              {githubRepos.map((item) => (
                <div
                  key={item.github_repo_id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-zinc-200">
                      {item.full_name}
                    </p>
                    <p className="truncate text-[11px] text-zinc-500">
                      {item.primary_language || "Unknown"} · {item.default_branch}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => connectMutation.mutate(item.full_name)}
                    disabled={connectMutation.isPending}
                    className="rounded border border-[#262830] bg-[#111216] px-2.5 py-1 text-[11px] font-medium text-blue-400 hover:border-blue-500/40 transition-colors shrink-0"
                  >
                    Connect
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
