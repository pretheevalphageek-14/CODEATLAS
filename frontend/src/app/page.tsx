"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Compass,
  FolderGit2,
  FolderOpen,
  GitBranch,
  History,
  Settings,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StartupSplash } from "@/components/layout/startup-splash";
import { fetchRecentProjects, openLocalProject } from "@/lib/api";
import { isTauriRuntime, pickLocalFolder } from "@/lib/desktop";

export default function WelcomePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [localPath, setLocalPath] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: recentProjects = [] } = useQuery({
    queryKey: ["recent-projects"],
    queryFn: fetchRecentProjects,
  });

  const openMutation = useMutation({
    mutationFn: (path: string) => openLocalProject(path),
    onSuccess: async (repo) => {
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ["recent-projects"] });
      await queryClient.invalidateQueries({ queryKey: ["repositories"] });
      router.push(`/repositories/detail?id=${repo.id}`);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Failed to open project");
    },
  });

  const handleOpenFolder = async () => {
    setErrorMsg(null);
    if (isTauriRuntime()) {
      const picked = await pickLocalFolder();
      if (picked) {
        openMutation.mutate(picked);
      }
      return;
    }
    if (localPath.trim()) {
      openMutation.mutate(localPath.trim());
    } else {
      router.push("/repositories");
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      <StartupSplash />

      <header className="border-b border-[#262830] bg-[#0f1014]/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-blue-500/30 bg-blue-500/15 text-blue-400">
              <Compass className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight">CODEATLAS</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100"
            >
              <Settings className="h-3.5 w-3.5" />
              Settings
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
            >
              Workspace
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-6 py-12">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Start Actions */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
                CODEATLAS Desktop
              </h1>
              <p className="mt-1 text-xs text-zinc-400">
                Navigate. Understand. Debug. Build. Open a local codebase or connect GitHub.
              </p>
            </div>

            <div className="space-y-3">
              <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <FolderOpen className="h-4 w-4 text-blue-400" />
                    <span className="text-sm font-medium text-zinc-100">
                      Open Local Project
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenFolder}
                    disabled={openMutation.isPending}
                    className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                  >
                    {openMutation.isPending ? "Opening..." : "Browse Folder"}
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={localPath}
                    onChange={(e) => setLocalPath(e.target.value)}
                    placeholder="Or enter local folder path (e.g. X:\Projects\my-app)"
                    className="h-8 flex-1 rounded-md border border-[#262830] bg-[#111216] px-3 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!localPath.trim() || openMutation.isPending}
                    onClick={() => openMutation.mutate(localPath.trim())}
                    className="rounded-md border border-[#262830] bg-[#111216] px-3 text-xs text-zinc-200 hover:border-zinc-700 disabled:opacity-50"
                  >
                    Open Path
                  </button>
                </div>

                {errorMsg && (
                  <p className="text-xs text-rose-400">{errorMsg}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Link
                  href="/repositories"
                  className="flex items-center justify-between rounded-lg border border-[#262830] bg-[#16181d] p-4 hover:border-zinc-700 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <FolderGit2 className="h-4 w-4 text-violet-400" />
                    <div>
                      <p className="text-xs font-medium text-zinc-100">
                        Connect GitHub Repo
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        Public or private repositories
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
                </Link>

                <Link
                  href="/login"
                  className="flex items-center justify-between rounded-lg border border-[#262830] bg-[#16181d] p-4 hover:border-zinc-700 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    <div>
                      <p className="text-xs font-medium text-zinc-100">
                        Connect GitHub Account
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        Encrypted OAuth credentials
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
                </Link>
              </div>
            </div>
          </div>

          {/* Right: Recent Projects (Real Persisted Data Only) */}
          <div className="lg:col-span-5 rounded-lg border border-[#262830] bg-[#16181d] p-5">
            <div className="flex items-center gap-2 border-b border-[#262830] pb-3">
              <History className="h-4 w-4 text-blue-400" />
              <h2 className="text-sm font-medium text-zinc-100">
                Recent Projects
              </h2>
            </div>

            {recentProjects.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-xs font-medium text-zinc-300">
                  No recent projects yet
                </p>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Open a local folder or connect a GitHub repository to begin.
                </p>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-[#262830]">
                {recentProjects.slice(0, 6).map((proj) => (
                  <Link
                    key={proj.id}
                    href={`/repositories/detail?id=${proj.id}`}
                    className="flex items-center justify-between py-2.5 hover:text-blue-400 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-200">
                        {proj.full_name}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500">
                        {proj.source_type === "local"
                          ? proj.local_path
                          : `${proj.primary_language || "Repo"} · ${proj.selected_branch}`}
                      </p>
                    </div>
                    <GitBranch className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
