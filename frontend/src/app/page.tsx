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
import { GlassPanel } from "@/components/ui/glass-panel";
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
    <div className="relative min-h-screen flex flex-col text-[var(--atlas-text-primary)]">
      <StartupSplash />

      {/* Fixed Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--atlas-bg-base)]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/backgrounds/atlas-bg.png"
          alt=""
          className="h-full w-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{ background: "var(--atlas-overlay-dense)" }}
        />
      </div>

      <header className="relative z-10 mx-4 mt-3 flex h-13 items-center justify-between rounded-xl px-5 atlas-glass">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--atlas-glass-border-strong)] bg-[var(--atlas-ice-soft)] text-[var(--atlas-ice)]">
            <Compass className="h-4 w-4" />
          </div>
          <span className="font-display text-xs tracking-[0.2em]">CODEATLAS</span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--atlas-text-muted)] hover:text-[var(--atlas-text-primary)]"
          >
            <Settings className="h-3.5 w-3.5" />
            Settings
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--atlas-ice)]/40 bg-[var(--atlas-ice-soft)] px-3 py-1.5 text-xs font-medium text-[var(--atlas-ice)] hover:bg-[var(--atlas-ice)]/20"
          >
            Command Center
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 mx-auto w-full max-w-5xl px-6 py-12">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Start Actions */}
          <div className="lg:col-span-7 space-y-5">
            <div>
              <h1 className="font-display text-2xl tracking-[0.14em] text-[var(--atlas-text-primary)]">
                CODEATLAS
              </h1>
              <p className="mt-1.5 text-xs text-[var(--atlas-text-muted)]">
                Navigate. Understand. Debug. Build. Open a local codebase or connect GitHub.
              </p>
            </div>

            <div className="space-y-4">
              <GlassPanel className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <FolderOpen className="h-4 w-4 text-[var(--atlas-ice)]" />
                    <span className="text-sm font-medium text-[var(--atlas-text-primary)]">
                      Open Local Project
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenFolder}
                    disabled={openMutation.isPending}
                    className="rounded-lg border border-[var(--atlas-ice)]/40 bg-[var(--atlas-ice-soft)] px-3 py-1.5 text-xs font-medium text-[var(--atlas-ice)] hover:bg-[var(--atlas-ice)]/20 disabled:opacity-50"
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
                    className="h-8 flex-1 rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] px-3 text-xs text-[var(--atlas-text-primary)] placeholder:text-[var(--atlas-text-muted)] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!localPath.trim() || openMutation.isPending}
                    onClick={() => openMutation.mutate(localPath.trim())}
                    className="rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] px-3 text-xs text-[var(--atlas-text-secondary)] hover:text-[var(--atlas-text-primary)] disabled:opacity-50"
                  >
                    Open Path
                  </button>
                </div>

                {errorMsg && (
                  <p className="text-xs text-[var(--atlas-risk)]">{errorMsg}</p>
                )}
              </GlassPanel>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Link href="/repositories" className="block">
                  <GlassPanel interactive className="flex items-center justify-between p-4">
                    <div className="flex items-center gap-2.5">
                      <FolderGit2 className="h-4 w-4 text-[var(--atlas-copper)]" />
                      <div>
                        <p className="text-xs font-medium text-[var(--atlas-text-primary)]">
                          Connect GitHub Repo
                        </p>
                        <p className="text-[11px] text-[var(--atlas-text-muted)]">
                          Public or private repositories
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--atlas-text-muted)]" />
                  </GlassPanel>
                </Link>

                <Link href="/login" className="block">
                  <GlassPanel interactive className="flex items-center justify-between p-4">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="h-4 w-4 text-[var(--atlas-success)]" />
                      <div>
                        <p className="text-xs font-medium text-[var(--atlas-text-primary)]">
                          Connect GitHub Account
                        </p>
                        <p className="text-[11px] text-[var(--atlas-text-muted)]">
                          Encrypted OAuth credentials
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--atlas-text-muted)]" />
                  </GlassPanel>
                </Link>
              </div>
            </div>
          </div>

          {/* Right: Recent Projects (Real Persisted Data Only) */}
          <GlassPanel className="lg:col-span-5 p-5">
            <div className="flex items-center gap-2 border-b border-[var(--atlas-glass-border)] pb-3">
              <History className="h-4 w-4 text-[var(--atlas-ice)]" />
              <h2 className="text-sm font-medium text-[var(--atlas-text-primary)]">
                Recent Projects
              </h2>
            </div>

            {recentProjects.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-xs font-medium text-[var(--atlas-text-secondary)]">
                  No recent projects yet
                </p>
                <p className="mt-1 text-[11px] text-[var(--atlas-text-muted)]">
                  Open a local folder or connect a GitHub repository to begin.
                </p>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-[var(--atlas-glass-border)]">
                {recentProjects.slice(0, 6).map((proj) => (
                  <Link
                    key={proj.id}
                    href={`/repositories/detail?id=${proj.id}`}
                    className="flex items-center justify-between py-2.5 hover:text-[var(--atlas-ice)] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--atlas-text-primary)]">
                        {proj.full_name}
                      </p>
                      <p className="truncate text-[11px] text-[var(--atlas-text-muted)]">
                        {proj.source_type === "local"
                          ? proj.local_path
                          : `${proj.primary_language || "Repo"} · ${proj.selected_branch}`}
                      </p>
                    </div>
                    <GitBranch className="h-3.5 w-3.5 shrink-0 text-[var(--atlas-text-muted)]" />
                  </Link>
                ))}
              </div>
            )}
          </GlassPanel>
        </div>
      </main>
    </div>
  );
}
