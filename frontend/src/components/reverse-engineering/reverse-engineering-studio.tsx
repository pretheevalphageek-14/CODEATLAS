"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Cpu,
  Database,
  Download,
  GitBranch,
  Layers,
  Loader2,
  Play,
  Route,
  ScanSearch,
  ShieldAlert,
  Workflow,
} from "lucide-react";
import { useState } from "react";
import { GlassPanel } from "@/components/ui/glass-panel";
import {
  fetchRepositories,
  fetchReverseEngineeringReports,
  runReverseEngineeringScan,
  type ReverseEngineeringReport,
  type ReverseEngineeringScanMode,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/store/ui-store";

const SCAN_MODES: {
  id: ReverseEngineeringScanMode;
  title: string;
  subtitle: string;
  scope: string;
}[] = [
  {
    id: "quick_scan",
    title: "Quick Scan",
    subtitle: "Tech stack, entry points & architecture layers",
    scope: "Fast structural fingerprint from Knowledge Graph & manifests",
  },
  {
    id: "deep_analysis",
    title: "Deep Analysis",
    subtitle: "API discovery, DB schemas & hub modules",
    scope: "Parses route handlers, ORM models, and module boundaries",
  },
  {
    id: "forensic_analysis",
    title: "Forensic Analysis",
    subtitle: "Execution flows, cycles & full technical dossier",
    scope: "Multi-hop KG traces, structural risks, and Markdown export",
  },
];

type StudioTab = "overview" | "api_schema" | "flows" | "forensics";

export function ReverseEngineeringStudio() {
  const queryClient = useQueryClient();
  const { selectedRepoId, setSelectedRepoId } = useUIStore();
  const [selectedMode, setSelectedMode] =
    useState<ReverseEngineeringScanMode>("deep_analysis");
  const [activeTab, setActiveTab] = useState<StudioTab>("overview");
  const [selectedReportId, setSelectedReportId] = useState<number | null>(null);

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  const activeRepoId = selectedRepoId ?? repos[0]?.id ?? null;

  const { data: reports = [], isLoading: reportsLoading } = useQuery({
    queryKey: ["reverse-engineering-reports", activeRepoId],
    queryFn: () => fetchReverseEngineeringReports(activeRepoId!),
    enabled: activeRepoId !== null,
  });

  const scanMutation = useMutation({
    mutationFn: () => runReverseEngineeringScan(activeRepoId!, selectedMode),
    onSuccess: (created) => {
      setSelectedReportId(created.id);
      queryClient.invalidateQueries({
        queryKey: ["reverse-engineering-reports", activeRepoId],
      });
    },
  });

  const activeReport: ReverseEngineeringReport | null =
    reports.find((r) => r.id === selectedReportId) ?? reports[0] ?? null;

  const handleExportMarkdown = () => {
    if (!activeReport?.markdown_report) return;
    const blob = new Blob([activeReport.markdown_report], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `codeatlas-dossier-${activeReport.scan_mode}-${activeReport.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <GlassPanel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[var(--accent-blue)]/10 text-[var(--accent-blue)]">
              <ScanSearch className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                Reverse Engineering Studio
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Reconstruct architecture, APIs, schemas, and execution flows from the Knowledge Graph
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select repository"
              value={activeRepoId ?? ""}
              onChange={(e) => {
                const next = Number(e.target.value);
                setSelectedRepoId(Number.isFinite(next) ? next : null);
                setSelectedReportId(null);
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

            <button
              type="button"
              disabled={!activeRepoId || scanMutation.isPending}
              onClick={() => scanMutation.mutate()}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--accent-blue)]/40 bg-[var(--accent-blue)]/20 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[var(--accent-blue)]/30 disabled:opacity-50"
            >
              {scanMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              Run {SCAN_MODES.find((m) => m.id === selectedMode)?.title}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {SCAN_MODES.map((mode) => {
            const active = selectedMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setSelectedMode(mode.id)}
                className={cn(
                  "rounded-xl border p-3 text-left transition",
                  active
                    ? "border-[var(--accent-blue)]/60 bg-[var(--accent-blue)]/10"
                    : "border-white/10 bg-black/25 hover:border-white/20"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs uppercase tracking-wider text-white">
                    {mode.title}
                  </span>
                  {active && (
                    <span className="rounded bg-[var(--accent-blue)]/20 px-1.5 py-0.5 text-[10px] text-[var(--accent-blue)]">
                      Selected
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-white/85">{mode.subtitle}</p>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">{mode.scope}</p>
              </button>
            );
          })}
        </div>
      </GlassPanel>

      {scanMutation.isError && (
        <GlassPanel className="border-[var(--accent-red)]/40 p-3 text-xs text-[var(--accent-red)]">
          {(scanMutation.error as Error)?.message || "Reverse engineering scan failed."}
        </GlassPanel>
      )}

      {!activeRepoId ? (
        <GlassPanel className="p-8 text-center text-xs text-[var(--text-muted)]">
          Connect and index a repository first to run Reverse Engineering analysis.
        </GlassPanel>
      ) : reportsLoading ? (
        <GlassPanel className="flex items-center justify-center gap-2 p-8 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading reverse engineering telemetry...
        </GlassPanel>
      ) : !activeReport ? (
        <GlassPanel className="p-8 text-center">
          <Cpu className="mx-auto h-7 w-7 text-[var(--accent-blue)]/70" />
          <p className="mt-2 text-sm text-white">No Reverse Engineering scans yet</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Choose Quick Scan, Deep Analysis, or Forensic Analysis above and click Run.
          </p>
        </GlassPanel>
      ) : (
        <div className="space-y-4">
          <GlassPanel className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded border border-[var(--accent-blue)]/30 bg-[var(--accent-blue)]/10 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--accent-blue)]">
                    {activeReport.scan_mode.replace("_", " ")}
                  </span>
                  <span
                    className={cn(
                      "rounded px-2 py-0.5 font-mono text-[10px] uppercase",
                      activeReport.status === "completed"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-[var(--accent-copper)]/20 text-[var(--accent-copper)]"
                    )}
                  >
                    {activeReport.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-white/90">{activeReport.summary}</p>
              </div>

              <div className="flex items-center gap-2">
                {reports.length > 1 && (
                  <select
                    aria-label="Scan history"
                    value={activeReport.id}
                    onChange={(e) => setSelectedReportId(Number(e.target.value))}
                    className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs text-white"
                  >
                    {reports.map((r) => (
                      <option key={r.id} value={r.id}>
                        #{r.id} · {r.scan_mode}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white transition hover:bg-white/10"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Dossier
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-3">
              {[
                { id: "overview" as const, label: "Overview & Tech Stack", icon: Layers },
                {
                  id: "api_schema" as const,
                  label: `APIs (${activeReport.api_endpoints.length}) & Schemas (${activeReport.database_models.length})`,
                  icon: Route,
                },
                {
                  id: "flows" as const,
                  label: `Execution Flows (${activeReport.execution_flows.length})`,
                  icon: Workflow,
                },
                {
                  id: "forensics" as const,
                  label: `Forensics (${activeReport.forensic_findings.length}) & Dossier`,
                  icon: ShieldAlert,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition",
                      active
                        ? "bg-[var(--accent-blue)]/20 text-white border border-[var(--accent-blue)]/40"
                        : "text-[var(--text-muted)] hover:bg-white/5 hover:text-white"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </GlassPanel>

          {activeTab === "overview" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <GlassPanel className="p-4">
                <h2 className="font-display text-xs uppercase tracking-wider text-white">
                  Technology Fingerprint
                </h2>
                <div className="mt-3 space-y-2">
                  {activeReport.tech_stack.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No technology signals detected. Index the repository first.
                    </p>
                  ) : (
                    activeReport.tech_stack.map((tech, idx) => (
                      <div
                        key={`${tech.name}-${idx}`}
                        className="flex items-start justify-between rounded-lg border border-white/10 bg-black/25 px-3 py-2"
                      >
                        <div>
                          <div className="text-xs font-medium text-white">{tech.name}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {tech.evidence.join(", ")}
                          </div>
                        </div>
                        <span className="rounded bg-white/5 px-2 py-0.5 text-[10px] text-[var(--accent-blue)]">
                          {tech.category}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </GlassPanel>

              <GlassPanel className="p-4">
                <h2 className="font-display text-xs uppercase tracking-wider text-white">
                  Architecture Layers & Entry Points
                </h2>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Files</div>
                    <div className="font-display text-lg text-white">
                      {activeReport.architecture.total_files}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-black/25 p-2.5">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">KG Nodes / Edges</div>
                    <div className="font-display text-lg text-[var(--accent-blue)]">
                      {activeReport.architecture.total_kg_nodes} / {activeReport.architecture.total_kg_edges}
                    </div>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5">
                  {activeReport.architecture.layers.map((layer) => (
                    <div
                      key={layer.layer}
                      className="flex items-center justify-between rounded border border-white/10 bg-black/20 px-2.5 py-1.5 text-xs"
                    >
                      <span className="uppercase tracking-wider text-white/90">{layer.layer}</span>
                      <span className="font-mono text-[var(--accent-blue)]">
                        {layer.file_count} files
                      </span>
                    </div>
                  ))}
                </div>

                {activeReport.architecture.entry_points.length > 0 && (
                  <div className="mt-3">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      Detected Entry Points
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {activeReport.architecture.entry_points.map((ep) => (
                        <span
                          key={ep}
                          className="rounded border border-white/10 bg-black/30 px-2 py-0.5 font-mono text-[11px] text-white/85"
                        >
                          {ep}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </GlassPanel>
            </div>
          )}

          {activeTab === "api_schema" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <GlassPanel className="p-4">
                <div className="flex items-center gap-2">
                  <Route className="h-4 w-4 text-[var(--accent-blue)]" />
                  <h2 className="font-display text-xs uppercase tracking-wider text-white">
                    Discovered API Endpoints
                  </h2>
                </div>
                <div className="mt-3 space-y-2">
                  {activeReport.api_endpoints.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No API endpoints found in this scan. Run Deep Analysis or Forensic Analysis on an API codebase.
                    </p>
                  ) : (
                    activeReport.api_endpoints.map((ep, idx) => (
                      <div
                        key={`${ep.method}-${ep.path}-${idx}`}
                        className="rounded-lg border border-white/10 bg-black/25 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs text-white">
                            <span className="mr-2 rounded bg-[var(--accent-blue)]/20 px-1.5 py-0.5 text-[10px] text-[var(--accent-blue)]">
                              {ep.method}
                            </span>
                            {ep.path}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)]">{ep.framework}</span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                          {ep.handler} · {ep.file_path}:{ep.line_number}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </GlassPanel>

              <GlassPanel className="p-4">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-[var(--accent-copper)]" />
                  <h2 className="font-display text-xs uppercase tracking-wider text-white">
                    Database Models & Tables
                  </h2>
                </div>
                <div className="mt-3 space-y-2">
                  {activeReport.database_models.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No ORM or SQL schema models detected in this scan.
                    </p>
                  ) : (
                    activeReport.database_models.map((m, idx) => (
                      <div
                        key={`${m.model_name}-${idx}`}
                        className="rounded-lg border border-white/10 bg-black/25 p-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-white">
                            {m.model_name}
                            {m.table_name ? ` (${m.table_name})` : ""}
                          </span>
                          <span className="text-[10px] text-[var(--accent-copper)]">{m.orm}</span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                          {m.file_path}:{m.line_number}
                        </div>
                        {m.fields.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {m.fields.map((f) => (
                              <span
                                key={f}
                                className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-white/80"
                              >
                                {f}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </GlassPanel>
            </div>
          )}

          {activeTab === "flows" && (
            <GlassPanel className="p-4">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-[var(--accent-blue)]" />
                <h2 className="font-display text-xs uppercase tracking-wider text-white">
                  Reconstructed Execution Flows
                </h2>
              </div>
              <div className="mt-3 space-y-2.5">
                {activeReport.execution_flows.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    Run Forensic Analysis to reconstruct multi-hop execution traces from the Knowledge Graph.
                  </p>
                ) : (
                  activeReport.execution_flows.map((flow, idx) => (
                    <div
                      key={`${flow.entry_point}-${idx}`}
                      className="rounded-lg border border-white/10 bg-black/25 p-3"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-white">{flow.flow_type}</span>
                        <span className="font-mono text-[11px] text-[var(--accent-blue)]">
                          depth {flow.depth}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-white/85">
                        {flow.steps.map((step, sIdx) => (
                          <span key={`${step}-${sIdx}`} className="inline-flex items-center gap-1.5">
                            <span className="rounded border border-white/10 bg-black/40 px-2 py-0.5">
                              {step}
                            </span>
                            {sIdx < flow.steps.length - 1 && (
                              <span className="text-[var(--accent-copper)]">-&gt;</span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </GlassPanel>
          )}

          {activeTab === "forensics" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <GlassPanel className="p-4">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-[var(--accent-copper)]" />
                  <h2 className="font-display text-xs uppercase tracking-wider text-white">
                    Forensic Findings
                  </h2>
                </div>
                <div className="mt-3 space-y-2">
                  {activeReport.forensic_findings.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No forensic findings in this report. Run Forensic Analysis for structural and cycle checks.
                    </p>
                  ) : (
                    activeReport.forensic_findings.map((fd) => (
                      <div
                        key={fd.finding_id}
                        className="rounded-lg border border-white/10 bg-black/25 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-white">{fd.title}</span>
                          <span className="rounded bg-[var(--accent-copper)]/20 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--accent-copper)]">
                            {fd.severity}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-white/80">{fd.description}</p>
                        <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                          {fd.evidence}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </GlassPanel>

              <GlassPanel className="p-4">
                <h2 className="font-display text-xs uppercase tracking-wider text-white">
                  Markdown Technical Dossier
                </h2>
                <pre className="mt-3 max-h-[420px] overflow-auto rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-white/85 whitespace-pre-wrap">
                  {activeReport.markdown_report}
                </pre>
              </GlassPanel>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
