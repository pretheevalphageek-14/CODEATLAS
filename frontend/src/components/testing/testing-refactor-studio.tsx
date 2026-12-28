"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Check,
  Copy,
  FlaskConical,
  Loader2,
  Sparkles,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import { GlassPanel } from "@/components/ui/glass-panel";
import {
  fetchRefactoringPlan,
  fetchRepositories,
  fetchTestGaps,
  generateTestSkeleton,
  type GeneratedTestResponse,
} from "@/lib/api";
import { useUIStore } from "@/store/ui-store";

export function TestingRefactorStudio() {
  const { selectedRepoId, setSelectedRepoId } = useUIStore();
  const [generatedTest, setGeneratedTest] = useState<GeneratedTestResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  const activeRepoId = selectedRepoId ?? repos[0]?.id ?? null;

  const { data: gaps, isLoading: gapsLoading } = useQuery({
    queryKey: ["test-gaps", activeRepoId],
    queryFn: () => fetchTestGaps(activeRepoId!),
    enabled: activeRepoId !== null,
  });

  const { data: refactorPlan } = useQuery({
    queryKey: ["refactoring-plan", activeRepoId],
    queryFn: () => fetchRefactoringPlan(activeRepoId!),
    enabled: activeRepoId !== null,
  });

  const genMutation = useMutation({
    mutationFn: (filePath: string) =>
      generateTestSkeleton(activeRepoId!, filePath),
    onSuccess: (res) => {
      setGeneratedTest(res);
      setCopied(false);
    },
  });

  const handleCopy = async () => {
    if (!generatedTest) return;
    await navigator.clipboard.writeText(generatedTest.test_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-4">
      <GlassPanel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[var(--accent-blue)]/10 text-[var(--accent-blue)]">
              <FlaskConical className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                Automated Testing & Refactoring
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                AST-grounded unit test skeletons and Knowledge Graph safe refactoring plans
              </p>
            </div>
          </div>

          <select
            aria-label="Select repository"
            value={activeRepoId ?? ""}
            onChange={(e) => {
              const next = Number(e.target.value);
              setSelectedRepoId(Number.isFinite(next) ? next : null);
              setGeneratedTest(null);
            }}
            className="rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-xs text-white focus:border-[var(--accent-blue)] focus:outline-none"
          >
            {repos.length === 0 && <option value="">No repositories connected</option>}
            {repos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.full_name}
              </option>
            ))}
          </select>
        </div>
      </GlassPanel>

      {!activeRepoId ? (
        <GlassPanel className="p-8 text-center text-xs text-[var(--text-muted)]">
          Connect and index a repository to analyze test gaps and refactoring opportunities.
        </GlassPanel>
      ) : gapsLoading ? (
        <GlassPanel className="flex items-center justify-center gap-2 p-8 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Scanning test gaps & refactoring candidates...
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <GlassPanel className="p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xs uppercase tracking-wider text-white">
                Untested Source Candidates
              </h2>
              <span className="font-mono text-[11px] text-[var(--accent-blue)]">
                {gaps?.test_files_count ?? 0} test / {gaps?.source_files_count ?? 0} source
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {!gaps || gaps.untested_candidates.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No untested source candidates found (or repository needs indexing).
                </p>
              ) : (
                gaps.untested_candidates.map((item) => (
                  <div
                    key={item.file_path}
                    className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/25 p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs text-white">
                        {item.file_path}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {item.reason}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={genMutation.isPending}
                      onClick={() => genMutation.mutate(item.file_path)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--accent-blue)]/40 bg-[var(--accent-blue)]/20 px-2.5 py-1 text-[11px] text-white hover:bg-[var(--accent-blue)]/30"
                    >
                      <Sparkles className="h-3 w-3" />
                      Generate Test
                    </button>
                  </div>
                ))
              )}
            </div>
          </GlassPanel>

          <GlassPanel className="p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-[var(--accent-copper)]" />
                <h2 className="font-display text-xs uppercase tracking-wider text-white">
                  Safe Refactoring Plan
                </h2>
              </div>
            </div>

            <div className="mt-3 space-y-2.5">
              {!refactorPlan || refactorPlan.opportunities.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No high-priority refactoring opportunities detected.
                </p>
              ) : (
                refactorPlan.opportunities.map((op) => (
                  <div
                    key={op.opportunity_id}
                    className="rounded-lg border border-white/10 bg-black/25 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-white">{op.title}</span>
                      <span className="rounded bg-[var(--accent-copper)]/20 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--accent-copper)]">
                        {op.severity}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[var(--accent-blue)]">
                      {op.file_path}
                    </div>
                    <p className="mt-1 text-xs text-white/80">{op.rationale}</p>
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-[var(--text-muted)]">
                      {op.safe_steps.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </GlassPanel>

          {generatedTest && (
            <GlassPanel className="p-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xs uppercase tracking-wider text-white">
                    Generated Test Skeleton ({generatedTest.framework})
                  </h2>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    Target: {generatedTest.suggested_test_path} · Symbols:{" "}
                    {generatedTest.covered_symbols.join(", ") || "none"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white hover:bg-white/10"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy Skeleton"}
                </button>
              </div>
              <pre className="mt-3 max-h-[360px] overflow-auto rounded-lg border border-white/10 bg-black/45 p-3 font-mono text-xs text-white/90 whitespace-pre-wrap">
                {generatedTest.test_code}
              </pre>
            </GlassPanel>
          )}
        </div>
      )}
    </div>
  );
}
