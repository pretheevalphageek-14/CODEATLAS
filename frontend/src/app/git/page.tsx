"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { GitBranch, Sparkles } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { GlassPanel } from "@/components/ui/glass-panel";
import {
  fetchGitChangelog,
  fetchRepositories,
  suggestCommitMessage,
} from "@/lib/api";
import { useUIStore } from "@/store/ui-store";

export default function GitIntelligencePage() {
  const { selectedRepoId, setSelectedRepoId } = useUIStore();
  const [diffText, setDiffText] = useState("");
  const [suggestedMsg, setSuggestedMsg] = useState<string | null>(null);

  const { data: repos = [] } = useQuery({ queryKey: ["repositories"], queryFn: fetchRepositories });
  const repoId = selectedRepoId ?? repos[0]?.id ?? null;

  const { data: changelog } = useQuery({
    queryKey: ["git-changelog", repoId],
    queryFn: () => fetchGitChangelog(repoId!),
    enabled: repoId !== null,
  });

  const commitMutation = useMutation({
    mutationFn: () => suggestCommitMessage(repoId!, diffText),
    onSuccess: (res) => setSuggestedMsg(res.commit_message),
  });

  return (
    <AppShell breadcrumb="Git Intelligence" denseOverlay>
      <div className="space-y-4">
        <GlassPanel className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <GitBranch className="h-5 w-5 text-[var(--accent-blue)]" />
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                Git Intelligence & Release Notes
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Conventional Commit assistant from diffs and automated PR changelog generation
              </p>
            </div>
          </div>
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
        </GlassPanel>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <GlassPanel className="p-4 space-y-3">
            <h2 className="font-display text-xs uppercase tracking-wider text-white">
              Commit Message Assistant
            </h2>
            <textarea
              rows={5}
              value={diffText}
              onChange={(e) => setDiffText(e.target.value)}
              placeholder="Paste unified git diff (+++ b/path)..."
              className="w-full rounded-lg border border-white/10 bg-black/40 p-2.5 font-mono text-xs text-white focus:outline-none"
            />
            <button
              type="button"
              disabled={!repoId || !diffText.trim() || commitMutation.isPending}
              onClick={() => commitMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-blue)]/40 bg-[var(--accent-blue)]/20 px-3 py-1.5 text-xs text-white"
            >
              <Sparkles className="h-3.5 w-3.5" /> Suggest Commit Message
            </button>
            {suggestedMsg && (
              <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 font-mono text-xs text-emerald-300">
                {suggestedMsg}
              </div>
            )}
          </GlassPanel>

          <GlassPanel className="p-4 space-y-2">
            <h2 className="font-display text-xs uppercase tracking-wider text-white">
              Generated Changelog
            </h2>
            <pre className="max-h-72 overflow-auto rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-xs text-zinc-200 whitespace-pre-wrap">
              {changelog?.changelog_markdown || "Select a repository to view release notes."}
            </pre>
          </GlassPanel>
        </div>
      </div>
    </AppShell>
  );
}
