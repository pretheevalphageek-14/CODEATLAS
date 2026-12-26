"use client";

import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Activity,
  Bot,
  Bug,
  CheckCircle2,
  Database,
  FileCode2,
  FolderGit2,
  GitBranch,
  HeartPulse,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import Link from "next/link";
import {
  fetchGlobalAnalytics,
  fetchGlobalIndexingOverview,
  fetchRepositories,
  fetchSystemHealth,
} from "@/lib/api";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof FolderGit2;
  accent?: "blue" | "violet" | "neutral";
}

function KpiCard({ title, value, subtitle, icon: Icon, accent = "neutral" }: KpiCardProps) {
  return (
    <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4 transition-colors hover:border-[#323540]">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-400">{title}</span>
        <div
          className={cn(
            "flex h-7 w-7 items-center justify-center rounded-md border",
            accent === "blue" && "border-blue-500/25 bg-blue-500/10 text-blue-400",
            accent === "violet" && "border-violet-500/25 bg-violet-500/10 text-violet-400",
            accent === "neutral" && "border-[#262830] bg-[#111216] text-zinc-400"
          )}
        >
          <Icon className="h-3.5 w-3.5" />
        </div>
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="text-2xl font-semibold tracking-tight text-zinc-100">
          {value}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-zinc-500">{subtitle}</p>
    </div>
  );
}

export function DashboardOverview() {
  const {
    data: health,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["system-health"],
    queryFn: fetchSystemHealth,
    refetchInterval: 30_000,
  });

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  const { data: indexingOverview } = useQuery({
    queryKey: ["indexing-overview"],
    queryFn: fetchGlobalIndexingOverview,
  });

  const { data: analyticsOverview } = useQuery({
    queryKey: ["global-analytics"],
    queryFn: fetchGlobalAnalytics,
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            Developer Intelligence Overview
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Real-time platform health and repository intelligence workspace.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/repositories"
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors"
          >
            <FolderGit2 className="h-3.5 w-3.5" />
            Connect Repository
          </Link>
        </div>
      </div>

      {/* KPI Row — Live Connected Repositories + Honest Empty States */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Connected Repositories"
          value={String(repos.length)}
          subtitle={
            repos.length === 0
              ? "Connect a repository in Repositories"
              : `${repos.length} active GitHub ${repos.length === 1 ? "repository" : "repositories"}`
          }
          icon={FolderGit2}
          accent="blue"
        />
        <KpiCard
          title="Indexed Files"
          value={String(indexingOverview?.total_indexed_files ?? 0)}
          subtitle={
            indexingOverview && indexingOverview.total_indexed_files > 0
              ? `${indexingOverview.total_chunks} AST chunks · ${indexingOverview.total_dependencies} deps`
              : "Trigger indexing from a repository page"
          }
          icon={FileCode2}
          accent="violet"
        />
        <KpiCard
          title="Detected Issues"
          value={String(analyticsOverview?.total_detected_issues ?? 0)}
          subtitle={
            analyticsOverview && analyticsOverview.total_detected_issues > 0
              ? "Combined bug & security findings"
              : "Run Bug or Security scans to detect issues"
          }
          icon={Bug}
          accent="neutral"
        />
        <KpiCard
          title="Repository Health"
          value={
            analyticsOverview?.average_health_score !== null &&
            analyticsOverview?.average_health_score !== undefined
              ? `${analyticsOverview.average_health_score}%`
              : "N/A"
          }
          subtitle="Calculated from indexed files, findings & cycles"
          icon={HeartPulse}
          accent="neutral"
        />
      </div>

      {/* Main Grid: Activity Chart + Backend Health */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Repository Activity Panel */}
        <div className="lg:col-span-2 rounded-lg border border-[#262830] bg-[#16181d] p-5">
          <div className="flex items-center justify-between border-b border-[#262830] pb-3">
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Repository Activity
              </h2>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Indexing throughput, commit velocity, and analysis events
              </p>
            </div>
            <span className="rounded border border-[#262830] bg-[#111216] px-2 py-0.5 text-[11px] font-mono text-zinc-400">
              Empty State
            </span>
          </div>

          <div className="mt-6 flex h-52 flex-col items-center justify-center rounded-md border border-dashed border-[#262830] bg-[#111216]/60 px-4 text-center">
            <Activity className="h-7 w-7 text-zinc-600 mb-2.5" />
            <p className="text-xs font-medium text-zinc-300">
              No repository activity recorded yet
            </p>
            <p className="mt-1 max-w-md text-[11px] text-zinc-500">
              Activity charts will populate automatically once repository indexing begins in Phase 03.
            </p>
          </div>
        </div>

        {/* Live Backend Health Panel */}
        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-[#262830] pb-3">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-blue-400" />
                <h2 className="text-sm font-medium text-zinc-100">
                  System Health
                </h2>
              </div>
              <button
                type="button"
                onClick={() => refetch()}
                disabled={isFetching}
                aria-label="Refresh backend health"
                className="inline-flex items-center gap-1 rounded border border-[#262830] bg-[#111216] px-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-100 transition-colors disabled:opacity-50"
              >
                <RefreshCw
                  className={cn("h-3 w-3", isFetching && "animate-spin")}
                />
                Refresh
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {isLoading ? (
                <div className="rounded-md border border-[#262830] bg-[#111216] p-3 text-xs text-zinc-400">
                  Connecting to FastAPI backend...
                </div>
              ) : isError ? (
                <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                  <p className="font-medium">Backend unreachable</p>
                  <p className="mt-1 text-[11px] text-rose-400/80">
                    {error instanceof Error ? error.message : "Failed to reach /api/v1/health"}
                  </p>
                </div>
              ) : health ? (
                <>
                  <div className="flex items-center justify-between rounded-md border border-[#262830] bg-[#111216] px-3 py-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span className="text-xs font-medium text-zinc-200">
                        {health.service}
                      </span>
                    </div>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-mono uppercase text-emerald-400">
                      {health.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-md border border-[#262830] bg-[#111216] px-2.5 py-2">
                      <span className="text-zinc-500">Version</span>
                      <p className="font-mono text-zinc-200 mt-0.5">
                        v{health.version}
                      </p>
                    </div>
                    <div className="rounded-md border border-[#262830] bg-[#111216] px-2.5 py-2">
                      <span className="text-zinc-500">Environment</span>
                      <p className="font-mono text-zinc-200 mt-0.5">
                        {health.environment}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] font-medium text-zinc-400">
                      Infrastructure Configuration
                    </p>
                    {Object.entries(health.dependencies).map(([name, dep]) => (
                      <div
                        key={name}
                        className="flex items-center justify-between rounded border border-[#262830] bg-[#111216] px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="flex items-center gap-1.5">
                          <Database className="h-3 w-3 text-zinc-500" />
                          <span className="capitalize text-zinc-300">{name}</span>
                        </div>
                        <span className="font-mono text-[10px] text-blue-400">
                          {dep.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          </div>

          <p className="mt-4 text-[10px] font-mono text-zinc-500">
            Endpoint: GET /api/v1/health
          </p>
        </div>
      </div>

      {/* Bottom Row: Recent Repositories, Latest AI Insights, Indexing Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Recent Repositories */}
        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
          <div className="flex items-center justify-between border-b border-[#262830] pb-3">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-blue-400" />
              <h2 className="text-sm font-medium text-zinc-100">
                Recent Repositories
              </h2>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">
              {repos.length} total
            </span>
          </div>
          {repos.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center py-8 text-center">
              <FolderGit2 className="h-6 w-6 text-zinc-600 mb-2" />
              <p className="text-xs font-medium text-zinc-300">
                No repositories connected
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Connect a GitHub repository to start exploring its structure.
              </p>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-[#262830]">
              {repos.slice(0, 4).map((repo) => (
                <Link
                  key={repo.id}
                  href={`/repositories/detail?id=${repo.id}`}
                  className="flex items-center justify-between py-2.5 hover:text-blue-400 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-zinc-200">
                      {repo.full_name}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {repo.primary_language || "Unknown"} · {repo.selected_branch}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 shrink-0">
                    <Star className="h-3 w-3" />
                    {repo.stars_count}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Latest AI Insights */}
        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
          <div className="flex items-center justify-between border-b border-[#262830] pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <h2 className="text-sm font-medium text-zinc-100">
                Latest AI Insights
              </h2>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">Idle</span>
          </div>
          <div className="mt-4 flex flex-col items-center justify-center py-8 text-center">
            <Bot className="h-6 w-6 text-zinc-600 mb-2" />
            <p className="text-xs font-medium text-zinc-300">
              No AI insights generated
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Grounded codebase reasoning and citations arrive in Phase 05.
            </p>
          </div>
        </div>

        {/* Indexing Activity */}
        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5">
          <div className="flex items-center justify-between border-b border-[#262830] pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-zinc-400" />
              <h2 className="text-sm font-medium text-zinc-100">
                Indexing Activity
              </h2>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">
              {indexingOverview?.recent_jobs.length ?? 0} jobs
            </span>
          </div>
          {!indexingOverview || indexingOverview.recent_jobs.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center py-8 text-center">
              <Activity className="h-6 w-6 text-zinc-600 mb-2" />
              <p className="text-xs font-medium text-zinc-300">
                No indexing jobs in queue
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Open a connected repository to run Tree-sitter AST indexing.
              </p>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-[#262830]">
              {indexingOverview.recent_jobs.slice(0, 4).map((job) => (
                <div
                  key={job.id}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-zinc-200">
                      Job #{job.id} · {job.branch}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {job.processed_files}/{job.total_files} files · {job.chunks_created} chunks
                    </p>
                  </div>
                  <span className="rounded border border-[#262830] bg-[#111216] px-2 py-0.5 font-mono text-[10px] uppercase text-blue-400">
                    {job.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
