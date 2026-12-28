"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Cpu,
  FileDiff,
  Loader2,
  Play,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { useState } from "react";
import { GlassPanel } from "@/components/ui/glass-panel";
import {
  approveAgentRun,
  fetchAgentRuns,
  fetchRepositories,
  runAutonomousAgent,
  type AgentRole,
  type AgentRunResponse,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/store/ui-store";

const AGENT_ROLES: { id: AgentRole; label: string; description: string }[] = [
  {
    id: "architecture_analyst",
    label: "Architecture Analyst",
    description: "Evaluates module boundaries, coupling, and dependency structure",
  },
  {
    id: "bug_hunter",
    label: "Bug Hunter",
    description: "Traces control-flow hotspots and potential defect paths",
  },
  {
    id: "refactor_planner",
    label: "Refactor Planner",
    description: "Proposes modularization steps and review-only diff plans",
  },
  {
    id: "security_auditor",
    label: "Security Auditor",
    description: "Reviews auth boundaries, input validation, and risky patterns",
  },
  {
    id: "documentation_specialist",
    label: "Docs Specialist",
    description: "Audits missing module/API documentation and onboarding gaps",
  },
  {
    id: "performance_specialist",
    label: "Perf Specialist",
    description: "Investigates N+1 queries, blocking async I/O, and hot paths",
  },
  {
    id: "testing_specialist",
    label: "Testing Specialist",
    description: "Identifies untested critical paths and edge-case coverage gaps",
  },
];

export function AgentWorkspace() {
  const queryClient = useQueryClient();
  const { selectedRepoId, setSelectedRepoId } = useUIStore();
  const [role, setRole] = useState<AgentRole>("architecture_analyst");
  const [goal, setGoal] = useState(
    "Analyze core module boundaries and propose safe refactoring improvements"
  );
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  const activeRepoId = selectedRepoId ?? repos[0]?.id ?? null;

  const { data: runs = [], isLoading } = useQuery({
    queryKey: ["agent-runs", activeRepoId],
    queryFn: () => fetchAgentRuns(activeRepoId!),
    enabled: activeRepoId !== null,
  });

  const runMutation = useMutation({
    mutationFn: () => runAutonomousAgent(activeRepoId!, role, goal.trim(), 4),
    onSuccess: (created) => {
      setSelectedRunId(created.id);
      queryClient.invalidateQueries({ queryKey: ["agent-runs", activeRepoId] });
    },
  });

  const approvalMutation = useMutation({
    mutationFn: (decision: "approved" | "rejected") =>
      approveAgentRun(activeRepoId!, activeRun!.id, decision),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agent-runs", activeRepoId] });
    },
  });

  const activeRun: AgentRunResponse | null =
    runs.find((r) => r.id === selectedRunId) ?? runs[0] ?? null;

  return (
    <div className="space-y-4">
      <GlassPanel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[var(--accent-blue)]/10 text-[var(--accent-blue)]">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                Autonomous AI Engineering Agents
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Sandboxed, read-only Knowledge Graph tool execution with review-only patch proposals
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" /> Host Filesystem Protected
            </span>
            <select
              aria-label="Select repository"
              value={activeRepoId ?? ""}
              onChange={(e) => {
                const next = Number(e.target.value);
                setSelectedRepoId(Number.isFinite(next) ? next : null);
                setSelectedRunId(null);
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
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-4">
          {AGENT_ROLES.map((item) => {
            const active = role === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRole(item.id)}
                className={cn(
                  "rounded-xl border p-3 text-left transition",
                  active
                    ? "border-[var(--accent-blue)]/60 bg-[var(--accent-blue)]/10"
                    : "border-white/10 bg-black/25 hover:border-white/20"
                )}
              >
                <div className="font-display text-xs uppercase tracking-wider text-white">
                  {item.label}
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {item.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Describe the engineering goal for the agent..."
            className="h-9 flex-1 min-w-[260px] rounded-lg border border-white/10 bg-black/40 px-3 text-xs text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:outline-none"
          />
          <button
            type="button"
            disabled={!activeRepoId || goal.trim().length < 3 || runMutation.isPending}
            onClick={() => runMutation.mutate()}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--accent-blue)]/40 bg-[var(--accent-blue)]/20 px-4 text-xs font-medium text-white hover:bg-[var(--accent-blue)]/30 disabled:opacity-50"
          >
            {runMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Launch Agent
          </button>
        </div>
      </GlassPanel>

      {!activeRepoId ? (
        <GlassPanel className="p-8 text-center text-xs text-[var(--text-muted)]">
          Connect and index a repository to launch autonomous engineering agents.
        </GlassPanel>
      ) : isLoading ? (
        <GlassPanel className="flex items-center justify-center gap-2 p-8 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading agent telemetry...
        </GlassPanel>
      ) : !activeRun ? (
        <GlassPanel className="p-8 text-center text-xs text-[var(--text-muted)]">
          No agent runs recorded yet. Select a role, enter a goal, and click Launch Agent.
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <GlassPanel className="p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-[var(--accent-blue)]" />
                <h2 className="font-display text-xs uppercase tracking-wider text-white">
                  Tool Execution Trace
                </h2>
              </div>
              {runs.length > 1 && (
                <select
                  aria-label="Agent run history"
                  value={activeRun.id}
                  onChange={(e) => setSelectedRunId(Number(e.target.value))}
                  className="rounded border border-white/10 bg-black/40 px-2 py-1 text-xs text-white"
                >
                  {runs.map((r) => (
                    <option key={r.id} value={r.id}>
                      #{r.id} · {r.agent_role}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <p className="mt-3 rounded-lg border border-white/10 bg-black/30 p-3 text-xs leading-relaxed text-white/90">
              {activeRun.final_summary}
            </p>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[var(--accent-blue)]">
                  tier: {activeRun.permission_tier ?? "proposed_modifications"}
                </span>
                <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[var(--accent-copper)]">
                  status: {activeRun.approval_status ?? "pending_approval"}
                </span>
                <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-zinc-300">
                  ~{activeRun.estimated_tokens ?? 0} tokens
                </span>
              </div>
              {activeRun.approval_status === "pending_approval" && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={approvalMutation.isPending}
                    onClick={() => approvalMutation.mutate("approved")}
                    className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-emerald-300 hover:bg-emerald-500/25"
                  >
                    Approve Plan
                  </button>
                  <button
                    type="button"
                    disabled={approvalMutation.isPending}
                    onClick={() => approvalMutation.mutate("rejected")}
                    className="rounded border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-rose-300 hover:bg-rose-500/25"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>

            <div className="mt-3 space-y-2">
              {activeRun.steps.map((step) => (
                <div
                  key={step.step_index}
                  className="rounded-lg border border-white/10 bg-black/25 p-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[var(--accent-blue)]">
                      #{step.step_index} {step.tool_name}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {step.tool_input}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-white/80">{step.observation}</p>
                </div>
              ))}
            </div>
          </GlassPanel>

          <GlassPanel className="p-4">
            <div className="flex items-center gap-2">
              <FileDiff className="h-4 w-4 text-[var(--accent-copper)]" />
              <h2 className="font-display text-xs uppercase tracking-wider text-white">
                Sandboxed Patch Proposals (Review-Only)
              </h2>
            </div>
            <div className="mt-3 space-y-3">
              {activeRun.proposed_patches.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No patch proposals generated for this run.
                </p>
              ) : (
                activeRun.proposed_patches.map((patch, idx) => (
                  <div
                    key={`${patch.file_path}-${idx}`}
                    className="rounded-lg border border-white/10 bg-black/30 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-white">
                        {patch.file_path}
                      </span>
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                        applied_to_host: {String(patch.applied_to_host)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {patch.rationale}
                    </p>
                    <pre className="mt-2 overflow-auto rounded border border-white/10 bg-black/50 p-2.5 font-mono text-[11px] text-white/85 whitespace-pre-wrap">
                      {patch.diff_preview}
                    </pre>
                  </div>
                ))
              )}
            </div>
          </GlassPanel>
        </div>
      )}
    </div>
  );
}
