"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Boxes,
  Bug,
  ChevronDown,
  ChevronRight,
  Compass,
  Cpu,
  Download,
  FileCode2,
  FolderGit2,
  GitCommit,
  GitPullRequest,
  Info,
  ListTree,
  PanelLeft,
  PanelRight,
  Play,
  ShieldAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BlastRadiusPanel } from "@/components/dashboard/blast-radius-panel";
import { FileDetailCard } from "@/components/dashboard/file-detail-card";
import { GuidedTourCard } from "@/components/dashboard/guided-tour-card";
import { RepoDetailsDrawer } from "@/components/dashboard/repo-details-drawer";
import {
  RepoDomeCanvas,
  type RepoArtCanvasHandle,
} from "@/components/dashboard/repo-dome-canvas";
import { GlassPanel } from "@/components/ui/glass-panel";
import {
  fetchArchitectureGraph,
  fetchBugs,
  fetchCommits,
  fetchLanguages,
  fetchRepositories,
  fetchRepositoryAnalytics,
  fetchRepositoryIntelligence,
  fetchSecurityFindings,
  fetchStoredReviews,
  startRepositoryIndexing,
} from "@/lib/api";
import {
  computeBlastRadius,
  getTopConnectedFiles,
} from "@/lib/blast-radius";
import { savePngFile } from "@/lib/desktop";
import { cn } from "@/lib/utils";
import { useUIStore, type ArtMode } from "@/store/ui-store";

const ART_MODE_OPTIONS: { id: ArtMode; label: string }[] = [
  { id: "dome", label: "Dome" },
  { id: "galaxy", label: "Galaxy" },
  { id: "city", label: "City" },
  { id: "rings", label: "Rings" },
];

function MiniDomeIcon() {
  return (
    <svg
      viewBox="0 0 48 32"
      className="h-7 w-10 text-[var(--atlas-ice)]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      aria-hidden="true"
    >
      <path d="M4 26 A20 20 0 0 1 44 26" />
      <ellipse cx="24" cy="26" rx="20" ry="4" opacity="0.6" />
      <path d="M12 26 A12 18 0 0 1 36 26" opacity="0.55" />
      <line x1="24" y1="6" x2="24" y2="26" opacity="0.55" />
      <path d="M8 18 Q24 14 40 18" opacity="0.45" />
    </svg>
  );
}

export function DashboardOverview() {
  const queryClient = useQueryClient();
  const canvasRef = useRef<RepoArtCanvasHandle>(null);

  const {
    selectedRepoId,
    artMode,
    setArtMode,
    cycleArtMode,
    domeZoom,
    showEdges,
    domeFullscreen,
    domeResetNonce,
    leftDrawerOpen,
    rightDrawerOpen,
    setLeftDrawerOpen,
    setRightDrawerOpen,
    toggleDomeFullscreen,
  } = useUIStore();

  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const [showFileList, setShowFileList] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [introActive, setIntroActive] = useState(false);
  const [openSection, setOpenSection] = useState<"bugs" | "security" | "reviews" | null>(
    "bugs"
  );

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  const activeRepo =
    repos.find((r) => r.id === selectedRepoId) ?? repos[0] ?? null;
  const repoId = activeRepo?.id ?? null;

  // 1.8s skippable repo-open intro once per repo per session
  useEffect(() => {
    if (!repoId || typeof window === "undefined") return;
    const key = `codeatlas_intro_${repoId}`;
    if (sessionStorage.getItem(key)) {
      setIntroActive(false);
      return;
    }
    sessionStorage.setItem(key, "1");
    setIntroActive(true);
    const timer = setTimeout(() => setIntroActive(false), 1800);
    const skip = () => setIntroActive(false);
    window.addEventListener("pointerdown", skip, { once: true });
    window.addEventListener("keydown", skip, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
    };
  }, [repoId]);

  // 'M' keyboard shortcut to cycle Art Mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        cycleArtMode();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cycleArtMode]);

  const { data: intelligence } = useQuery({
    queryKey: ["repository-intelligence", repoId],
    queryFn: () => fetchRepositoryIntelligence(repoId as number),
    enabled: repoId !== null,
    refetchInterval: (q) => {
      const st = q.state.data?.latest_job?.status;
      return st === "queued" || st === "running" ? 1500 : false;
    },
  });

  const { data: analytics } = useQuery({
    queryKey: ["repo-analytics", repoId],
    queryFn: () => fetchRepositoryAnalytics(repoId as number),
    enabled: repoId !== null,
  });

  const { data: arch } = useQuery({
    queryKey: ["architecture-graph", repoId],
    queryFn: () => fetchArchitectureGraph(repoId as number),
    enabled: repoId !== null,
  });

  const { data: bugs = [] } = useQuery({
    queryKey: ["bugs", repoId],
    queryFn: () => fetchBugs(repoId as number),
    enabled: repoId !== null,
  });

  const { data: security = [] } = useQuery({
    queryKey: ["security-findings", repoId],
    queryFn: () => fetchSecurityFindings(repoId as number),
    enabled: repoId !== null,
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ["stored-reviews", repoId],
    queryFn: () => fetchStoredReviews(repoId as number),
    enabled: repoId !== null,
  });

  const { data: commits = [] } = useQuery({
    queryKey: ["repository-commits", repoId, activeRepo?.selected_branch],
    queryFn: () => fetchCommits(repoId as number, activeRepo?.selected_branch),
    enabled: repoId !== null && activeRepo?.source_type !== "local",
  });

  const { data: languagesData } = useQuery({
    queryKey: ["repository-languages", repoId],
    queryFn: () => fetchLanguages(repoId as number),
    enabled: repoId !== null,
  });

  const indexMutation = useMutation({
    mutationFn: () => startRepositoryIndexing(repoId as number, true),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["repository-intelligence", repoId],
      });
    },
  });

  const nodes = useMemo(() => arch?.nodes ?? [], [arch]);
  const edges = useMemo(() => arch?.edges ?? [], [arch]);
  const cycles = useMemo(() => arch?.circular_dependencies ?? [], [arch]);

  const selectedNode = useMemo(
    () => (selectedFile ? nodes.find((n) => n.id === selectedFile) ?? null : null),
    [nodes, selectedFile]
  );

  const blastRadius = useMemo(() => {
    if (!selectedFile || nodes.length === 0) return null;
    return computeBlastRadius(selectedFile, nodes, edges, bugs, security, cycles, 3);
  }, [selectedFile, nodes, edges, bugs, security, cycles]);

  const tourStops = useMemo(
    () => getTopConnectedFiles(nodes, edges, 5),
    [nodes, edges]
  );

  const tourFocusFile =
    tourIndex !== null && tourStops[tourIndex]
      ? tourStops[tourIndex].filePath
      : null;

  const callouts = useMemo(() => {
    if (nodes.length === 0) return [];
    const topFile = tourStops[0];
    const moduleCounts = new Map<string, number>();
    for (const n of nodes) {
      moduleCounts.set(n.module, (moduleCounts.get(n.module) ?? 0) + 1);
    }
    const largestMod = Array.from(moduleCounts.entries()).sort(
      (a, b) => b[1] - a[1]
    )[0];

    const list: { label: string; value: string; pos: string }[] = [];
    if (topFile) {
      list.push({
        label: "Hub File",
        value: `${topFile.label} (${topFile.connectionCount})`,
        pos: "top-14 left-3",
      });
    }
    if (largestMod) {
      list.push({
        label: "Largest Module",
        value: `${largestMod[0]} (${largestMod[1]} files)`,
        pos: "top-14 right-3",
      });
    }
    list.push({
      label: "Cycles",
      value: `${cycles.length} detected`,
      pos: "bottom-8 left-3",
    });
    return list.slice(0, 3);
  }, [nodes, tourStops, cycles.length]);

  const totalLangBytes = Object.values(languagesData?.languages ?? {}).reduce(
    (acc, n) => acc + n,
    0
  );
  const topLanguages = Object.entries(languagesData?.languages ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  const indexedCount = intelligence?.indexed_files ?? 0;
  const totalJobFiles = intelligence?.latest_job?.total_files || indexedCount;
  const indexPct =
    totalJobFiles > 0 ? Math.min(100, Math.round((indexedCount / totalJobFiles) * 100)) : 0;

  const handleExportPng = async () => {
    const dataUrl = canvasRef.current?.exportPng();
    if (!dataUrl) return;
    const safeName = (activeRepo?.name || "codeatlas").replace(/[^a-zA-Z0-9_-]/g, "-");
    await savePngFile(`${safeName}-${artMode}.png`, dataUrl);
  };

  const leftColumnContent = (
    <div className="flex h-full flex-col gap-3">
      <GlassPanel className="p-3.5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--atlas-text-muted)]">
              Repository Health
            </p>
            <p className="font-display mt-1 text-2xl text-[var(--atlas-text-primary)]">
              {analytics?.health_score !== null && analytics?.health_score !== undefined
                ? `${analytics.health_score}%`
                : "N/A"}
            </p>
          </div>
          <MiniDomeIcon />
        </div>
        <p className="mt-1.5 text-[11px] text-[var(--atlas-text-muted)]">
          {indexedCount > 0
            ? `${analytics?.circular_dependencies_count ?? 0} cycle(s) · ${analytics?.avg_lines_per_symbol ?? 0} avg lines`
            : "Index repository to compute score"}
        </p>
      </GlassPanel>

      <GlassPanel className="p-3.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[10px] uppercase tracking-[0.16em] text-[var(--atlas-text-muted)]">
            Indexed Files
          </span>
          <FileCode2 className="h-3.5 w-3.5 text-[var(--atlas-ice)]" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="font-display text-xl text-[var(--atlas-ice)]">
            {indexedCount}
          </span>
          <span className="text-xs text-[var(--atlas-text-muted)]">
            / {totalJobFiles}
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--atlas-glass-elevated)]">
          <div
            className="h-full rounded-full bg-[var(--atlas-ice)] transition-all duration-300"
            style={{ width: `${indexPct}%` }}
          />
        </div>
      </GlassPanel>

      <GlassPanel className="p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.16em] text-[var(--atlas-text-muted)]">
            AST Chunks
          </span>
          <Cpu className="h-3.5 w-3.5 text-[var(--atlas-copper)]" />
        </div>
        <p className="font-display mt-1 text-xl text-[var(--atlas-text-primary)]">
          {intelligence?.total_chunks ?? 0}
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--atlas-text-muted)]">
          Tree-sitter semantic symbols
        </p>
      </GlassPanel>

      <GlassPanel className="p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.16em] text-[var(--atlas-text-muted)]">
            Dependencies
          </span>
          <Boxes className="h-3.5 w-3.5 text-[var(--atlas-ice)]" />
        </div>
        <p className="font-display mt-1 text-xl text-[var(--atlas-text-primary)]">
          {intelligence?.total_dependencies ?? 0}
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--atlas-text-muted)]">
          Extracted import relationships
        </p>
      </GlassPanel>
    </div>
  );

  const rightColumnContent = (
    <div className="flex h-full flex-col gap-3 min-h-0">
      {selectedNode && repoId !== null && (
        <FileDetailCard
          repoId={repoId}
          node={selectedNode}
          edges={edges}
          bugs={bugs}
          security={security}
          onClose={() => setSelectedFile(null)}
        />
      )}

      {blastRadius && (
        <BlastRadiusPanel
          result={blastRadius}
          onClose={() => setSelectedFile(null)}
        />
      )}

      {tourIndex !== null && tourStops.length > 0 && (
        <GuidedTourCard
          stops={tourStops}
          index={tourIndex}
          onPrev={() => setTourIndex((i) => Math.max(0, (i ?? 0) - 1))}
          onNext={() =>
            setTourIndex((i) => Math.min(tourStops.length - 1, (i ?? 0) + 1))
          }
          onExit={() => setTourIndex(null)}
        />
      )}

      {!selectedNode && (
        <GlassPanel className="p-3 space-y-1.5">
          <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--atlas-text-muted)]">
            Diagnostics
          </p>
          {[
            {
              key: "bugs" as const,
              label: "Bugs",
              count: bugs.length,
              icon: Bug,
              href: "/bugs",
              items: bugs.slice(0, 2).map((b) => `${b.file_path}:${b.line_number} · ${b.title}`),
            },
            {
              key: "security" as const,
              label: "Security",
              count: security.length,
              icon: ShieldAlert,
              href: "/security",
              items: security.slice(0, 2).map((s) => `${s.file_path}:${s.line_number} · ${s.title}`),
            },
            {
              key: "reviews" as const,
              label: "Code Reviews",
              count: reviews.length,
              icon: GitPullRequest,
              href: "/code-reviews",
              items: reviews.slice(0, 2).map((r) => `PR #${r.pr_number} · ${r.risk_level}`),
            },
          ].map((row) => {
            const Icon = row.icon;
            const isOpen = openSection === row.key;
            return (
              <div
                key={row.key}
                className="rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)]"
              >
                <button
                  type="button"
                  onClick={() => setOpenSection(isOpen ? null : row.key)}
                  className="flex w-full items-center justify-between px-2.5 py-1.5 text-xs"
                >
                  <span className="flex items-center gap-1.5 text-[var(--atlas-text-secondary)]">
                    <Icon
                      className={cn(
                        "h-3.5 w-3.5",
                        row.count > 0 && row.key !== "reviews"
                          ? "text-[var(--atlas-risk)]"
                          : "text-[var(--atlas-ice)]"
                      )}
                    />
                    {row.label}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="font-display text-[11px] text-[var(--atlas-text-primary)]">
                      {row.count}
                    </span>
                    {isOpen ? (
                      <ChevronDown className="h-3 w-3 text-[var(--atlas-text-muted)]" />
                    ) : (
                      <ChevronRight className="h-3 w-3 text-[var(--atlas-text-muted)]" />
                    )}
                  </span>
                </button>
                {isOpen && (
                  <div className="border-t border-[var(--atlas-glass-border)] px-2.5 py-1.5 space-y-1 text-[10px] text-[var(--atlas-text-muted)]">
                    {row.items.length === 0 ? (
                      <Link href={row.href} className="block text-[var(--atlas-ice)] hover:underline">
                        No findings · Open {row.label}
                      </Link>
                    ) : (
                      row.items.map((txt, idx) => (
                        <p key={idx} className="truncate text-[var(--atlas-text-secondary)]">
                          {txt}
                        </p>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </GlassPanel>
      )}

      <GlassPanel className="p-3">
        <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--atlas-text-muted)]">
          Language Mix
        </p>
        {totalLangBytes === 0 ? (
          <p className="mt-2 text-[11px] text-[var(--atlas-text-muted)]">
            No language telemetry yet.
          </p>
        ) : (
          <div className="mt-2 space-y-2">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--atlas-glass-elevated)]">
              {topLanguages.map(([lang, bytes], idx) => (
                <div
                  key={lang}
                  style={{
                    width: `${(bytes / totalLangBytes) * 100}%`,
                    backgroundColor:
                      idx % 2 === 0 ? "var(--atlas-ice)" : "var(--atlas-copper)",
                    opacity: 1 - idx * 0.16,
                  }}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[var(--atlas-text-secondary)]">
              {topLanguages.map(([lang, bytes]) => (
                <span key={lang}>
                  {lang} {Math.round((bytes / totalLangBytes) * 100)}%
                </span>
              ))}
            </div>
          </div>
        )}
      </GlassPanel>

      {!selectedNode && !blastRadius && tourIndex === null && (
        <GlassPanel className="flex-1 min-h-0 p-3 flex flex-col">
          <div className="flex items-center justify-between">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--atlas-text-muted)]">
              Latest Commits
            </p>
            <GitCommit className="h-3.5 w-3.5 text-[var(--atlas-ice)]" />
          </div>
          {commits.length === 0 ? (
            <p className="mt-2 text-[11px] text-[var(--atlas-text-muted)]">
              {activeRepo?.source_type === "local"
                ? "Local project active."
                : "No recent commits loaded."}
            </p>
          ) : (
            <div className="mt-2 space-y-1.5 overflow-y-auto pr-1">
              {commits.slice(0, 4).map((c) => (
                <div
                  key={c.sha}
                  className="rounded border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] px-2 py-1 text-[11px]"
                >
                  <p className="truncate text-[var(--atlas-text-primary)]">{c.message}</p>
                  <p className="text-[10px] text-[var(--atlas-text-muted)]">
                    {c.sha.slice(0, 7)} · {c.author_name}
                  </p>
                </div>
              ))}
            </div>
          )}
        </GlassPanel>
      )}
    </div>
  );

  return (
    <div className="relative h-full w-full">
      {/* Compact Drawer Toggles below 1200px */}
      <div className="mb-2 flex items-center justify-between min-[1200px]:hidden">
        <button
          type="button"
          onClick={() => setLeftDrawerOpen(!leftDrawerOpen)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs atlas-glass text-[var(--atlas-ice)]"
        >
          <PanelLeft className="h-3.5 w-3.5" />
          Telemetry
        </button>
        <button
          type="button"
          onClick={() => setRightDrawerOpen(!rightDrawerOpen)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs atlas-glass text-[var(--atlas-copper)]"
        >
          Diagnostics
          <PanelRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Strict 12-Column Grid with 16px gaps */}
      <div className="grid h-full min-h-0 grid-cols-12 gap-4">
        {!domeFullscreen && (
          <aside className="hidden min-[1200px]:block min-[1200px]:col-span-3 min-h-0 overflow-y-auto pr-0.5">
            {leftColumnContent}
          </aside>
        )}

        <section
          className={cn(
            "relative flex min-h-0 flex-col items-center justify-between col-span-12",
            domeFullscreen ? "min-[1200px]:col-span-12" : "min-[1200px]:col-span-6"
          )}
        >
          {/* Repo Name + Details + Art Mode Switcher + Actions */}
          <div className="z-10 flex w-full flex-wrap items-center justify-between gap-2 px-2">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={!activeRepo}
                onClick={() => setDetailsOpen(true)}
                className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--atlas-ice)] rounded"
              >
                <h1 className="font-display text-sm sm:text-base tracking-[0.22em] uppercase text-[var(--atlas-text-primary)] hover:text-[var(--atlas-ice)] transition-colors">
                  {activeRepo ? activeRepo.name : "NO REPOSITORY"}
                </h1>
              </button>
              {activeRepo && (
                <button
                  type="button"
                  onClick={() => setDetailsOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] atlas-glass text-[var(--atlas-text-secondary)] hover:text-[var(--atlas-ice)]"
                >
                  <Info className="h-3 w-3" />
                  Details
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Art Mode Switcher (M) */}
              <div
                role="group"
                aria-label="Art modes"
                className="flex items-center rounded-lg p-0.5 atlas-glass text-[10px]"
              >
                {ART_MODE_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setArtMode(m.id)}
                    className={cn(
                      "rounded-md px-2 py-0.5 transition-colors",
                      artMode === m.id
                        ? "bg-[var(--atlas-ice-soft)] text-[var(--atlas-ice)]"
                        : "text-[var(--atlas-text-muted)] hover:text-[var(--atlas-text-primary)]"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {nodes.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleExportPng}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] atlas-glass text-[var(--atlas-text-secondary)] hover:text-[var(--atlas-text-primary)]"
                  >
                    <Download className="h-3 w-3" />
                    Export PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFileList((s) => !s)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] atlas-glass text-[var(--atlas-text-secondary)] hover:text-[var(--atlas-text-primary)]"
                  >
                    <ListTree className="h-3 w-3" />
                    Files
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setTourIndex(0);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] atlas-glass text-[var(--atlas-ice)] hover:border-[var(--atlas-ice)]/50"
                  >
                    <Compass className="h-3 w-3" />
                    Tour this repo
                  </button>
                </>
              )}
              {domeFullscreen && (
                <button
                  type="button"
                  onClick={toggleDomeFullscreen}
                  className="rounded-lg px-2.5 py-1 text-[11px] atlas-glass text-[var(--atlas-copper)]"
                >
                  Exit Fullscreen
                </button>
              )}
            </div>
          </div>

          <p className="z-10 w-full px-2 text-[11px] text-[var(--atlas-text-muted)]">
            {nodes.length >= 150
              ? "showing 150 files · press M to switch mode"
              : nodes.length > 0
              ? `${nodes.length} mapped files · click a light for blast radius · press M for mode`
              : activeRepo
              ? "Repository connected — awaiting AST index"
              : "Open a local folder or connect GitHub to initialize telemetry"}
          </p>

          {/* Spatial Art Canvas */}
          <div className="relative flex-1 w-full min-h-[280px]">
            <RepoDomeCanvas
              ref={canvasRef}
              repoId={repoId}
              artMode={artMode}
              nodes={nodes}
              edges={edges}
              zoom={domeZoom}
              showEdges={showEdges}
              resetNonce={domeResetNonce}
              selectedFile={selectedFile}
              blastRadius={blastRadius}
              tourFocusFile={tourFocusFile}
              introActive={introActive}
              onSelectFile={(file) => {
                setTourIndex(null);
                setSelectedFile(file);
              }}
            />

            {callouts.map((c) => (
              <div
                key={c.label}
                className={cn(
                  "pointer-events-none absolute hidden sm:flex items-center gap-2 rounded-lg px-2.5 py-1 text-[10px] atlas-glass",
                  c.pos
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--atlas-copper)]" />
                <span className="uppercase tracking-wider text-[var(--atlas-text-muted)]">
                  {c.label}:
                </span>
                <span className="text-[var(--atlas-text-primary)]">{c.value}</span>
              </div>
            ))}

            {showFileList && nodes.length > 0 && (
              <GlassPanel className="absolute right-3 top-2 z-20 max-h-64 w-64 overflow-y-auto p-2.5">
                <div className="mb-1.5 flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--atlas-text-muted)]">
                  <span>Select File ({nodes.length})</span>
                  <button
                    type="button"
                    onClick={() => setShowFileList(false)}
                    aria-label="Close file list"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-0.5">
                  {nodes.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setTourIndex(null);
                        setSelectedFile(n.id);
                        setShowFileList(false);
                      }}
                      className={cn(
                        "block w-full truncate rounded px-2 py-1 text-left text-[11px]",
                        selectedFile === n.id
                          ? "bg-[var(--atlas-copper-soft)] text-[var(--atlas-copper)]"
                          : "text-[var(--atlas-text-secondary)] hover:bg-[var(--atlas-ice-soft)]"
                      )}
                    >
                      {n.id}
                    </button>
                  ))}
                </div>
              </GlassPanel>
            )}

            {!activeRepo ? (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <GlassPanel className="pointer-events-auto p-5 text-center max-w-xs space-y-3">
                  <FolderGit2 className="mx-auto h-6 w-6 text-[var(--atlas-ice)]" />
                  <p className="text-xs font-medium text-[var(--atlas-text-primary)]">
                    No repository connected
                  </p>
                  <Link
                    href="/repositories"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--atlas-ice-soft)] border border-[var(--atlas-ice)]/40 px-3.5 py-1.5 text-xs font-medium text-[var(--atlas-ice)] hover:bg-[var(--atlas-ice)]/20"
                  >
                    Open folder / Connect GitHub
                  </Link>
                </GlassPanel>
              </div>
            ) : (
              indexedCount === 0 && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <GlassPanel className="pointer-events-auto p-5 text-center max-w-xs space-y-3">
                    <Cpu className="mx-auto h-6 w-6 text-[var(--atlas-copper)]" />
                    <p className="text-xs font-medium text-[var(--atlas-text-primary)]">
                      Repository not indexed yet
                    </p>
                    <button
                      type="button"
                      disabled={indexMutation.isPending}
                      onClick={() => indexMutation.mutate()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--atlas-copper-soft)] border border-[var(--atlas-copper)]/50 px-3.5 py-1.5 text-xs font-medium text-[var(--atlas-copper)] hover:bg-[var(--atlas-copper)]/25 disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {indexMutation.isPending ? "Starting..." : "Index repository"}
                    </button>
                  </GlassPanel>
                </div>
              )
            )}
          </div>
        </section>

        {!domeFullscreen && (
          <aside className="hidden min-[1200px]:block min-[1200px]:col-span-3 min-h-0 overflow-y-auto pl-0.5">
            {rightColumnContent}
          </aside>
        )}
      </div>

      {/* Repository Details Drawer */}
      <RepoDetailsDrawer
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        repo={activeRepo}
        intelligence={intelligence}
        analytics={analytics}
        nodes={nodes}
        edges={edges}
        cycles={cycles}
        commits={commits}
        languages={languagesData?.languages ?? {}}
        bugs={bugs}
        security={security}
      />

      {leftDrawerOpen && (
        <div className="fixed inset-0 z-40 flex min-[1200px]:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setLeftDrawerOpen(false)}
          />
          <div className="relative z-10 h-full w-72 overflow-y-auto p-3 atlas-glass">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--atlas-ice)]">
                Telemetry
              </span>
              <button
                type="button"
                onClick={() => setLeftDrawerOpen(false)}
                aria-label="Close telemetry drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {leftColumnContent}
          </div>
        </div>
      )}

      {rightDrawerOpen && (
        <div className="fixed inset-0 z-40 flex justify-end min-[1200px]:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setRightDrawerOpen(false)}
          />
          <div className="relative z-10 h-full w-72 overflow-y-auto p-3 atlas-glass">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--atlas-copper)]">
                Diagnostics
              </span>
              <button
                type="button"
                onClick={() => setRightDrawerOpen(false)}
                aria-label="Close diagnostics drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {rightColumnContent}
          </div>
        </div>
      )}
    </div>
  );
}
