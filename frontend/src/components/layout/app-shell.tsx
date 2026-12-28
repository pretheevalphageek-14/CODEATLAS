"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  BarChart3,
  Bot,
  Compass,
  Cpu,
  Eye,
  EyeOff,
  FileText,
  FlaskConical,
  FolderGit2,
  GitBranch,
  Layers,
  LayoutDashboard,
  Maximize2,
  Minimize2,
  Network,
  RotateCcw,
  ScanSearch,
  Search,
  Settings,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CommandPalette } from "@/components/layout/command-palette";
import { StartupSplash } from "@/components/layout/startup-splash";
import {
  fetchRepositories,
  fetchSystemHealth,
} from "@/lib/api";
import {
  getDesktopRuntimeInfo,
  isTauriRuntime,
  type DesktopRuntimeInfo,
} from "@/lib/desktop";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/store/ui-store";

interface DockItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
}

const DOCK_ITEMS: DockItem[] = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Workspaces", href: "/workspaces", icon: Layers },
  { label: "Repositories", href: "/repositories", icon: FolderGit2 },
  { label: "Architecture", href: "/architecture", icon: Network },
  { label: "Studio", href: "/reverse-engineering", icon: ScanSearch },
  { label: "Behavior", href: "/behavioral", icon: Activity },
  { label: "Agents", href: "/agents", icon: Cpu },
  { label: "Testing", href: "/testing", icon: FlaskConical },
  { label: "Assistant", href: "/assistant", icon: Bot },
  { label: "Docs", href: "/documentation", icon: FileText },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function AppShell({
  children,
  breadcrumb = "Telemetry",
  denseOverlay = false,
  showDomeControls = false,
  lockViewport = false,
}: {
  children: ReactNode;
  breadcrumb?: string;
  denseOverlay?: boolean;
  showDomeControls?: boolean;
  lockViewport?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [searchText, setSearchText] = useState("");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [desktopInfo, setDesktopInfo] = useState<DesktopRuntimeInfo | null>(null);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (prefersReducedMotion) return;
    const handleMove = (e: MouseEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 14;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 14;
      setParallax({
        x: Math.max(-8, Math.min(8, nx)),
        y: Math.max(-8, Math.min(8, ny)),
      });
    };
    window.addEventListener("mousemove", handleMove, { passive: true });
    return () => window.removeEventListener("mousemove", handleMove);
  }, [prefersReducedMotion]);

  const {
    selectedRepoId,
    setSelectedRepoId,
    showEdges,
    domeFullscreen,
    zoomInDome,
    zoomOutDome,
    resetDome,
    toggleEdges,
    toggleDomeFullscreen,
  } = useUIStore();

  useEffect(() => {
    getDesktopRuntimeInfo().then(setDesktopInfo);
  }, []);

  const { data: health, isError: healthError, isLoading: healthLoading } = useQuery({
    queryKey: ["system-health"],
    queryFn: fetchSystemHealth,
    refetchInterval: 30_000,
  });

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  useEffect(() => {
    if (repos.length > 0 && (selectedRepoId === null || !repos.some((r) => r.id === selectedRepoId))) {
      setSelectedRepoId(repos[0].id);
    }
  }, [repos, selectedRepoId, setSelectedRepoId]);

  const activeRepo = repos.find((r) => r.id === selectedRepoId) ?? repos[0] ?? null;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      const routeMap: Record<string, string> = {
        "1": "/dashboard",
        "2": "/repositories",
        "3": "/architecture",
        "4": "/assistant",
        "5": "/bugs",
        "6": "/security",
        "7": "/documentation",
        "8": "/analytics",
      };
      if (routeMap[key]) {
        e.preventDefault();
        router.push(routeMap[key]);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [router]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;
    import("@tauri-apps/api/event").then(({ listen }) => {
      listen<string>("menu-navigate", (event) => {
        if (event.payload) router.push(event.payload);
      }).then((fn) => {
        unlisten = fn;
      });
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [router]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim().toLowerCase();
    if (!q) return;
    const match = repos.find((r) => r.full_name.toLowerCase().includes(q));
    if (match) {
      setSelectedRepoId(match.id);
      setSearchText("");
      return;
    }
    if (q.includes("bug")) router.push("/bugs");
    else if (q.includes("sec")) router.push("/security");
    else if (q.includes("rev") || q.includes("pr")) router.push("/code-reviews");
    else if (q.includes("arch")) router.push("/architecture");
    else if (q.includes("doc")) router.push("/documentation");
    else if (q.includes("ana")) router.push("/analytics");
    else if (q.includes("set")) router.push("/settings");
    else if (q.includes("ai") || q.includes("ask")) router.push("/assistant");
  };

  return (
    <div
      className={cn(
        "relative flex flex-col text-[var(--atlas-text-primary)]",
        lockViewport ? "h-screen overflow-hidden" : "min-h-screen"
      )}
    >
      <StartupSplash />

      {/* Fixed Full-Screen Background Wave + Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--atlas-bg-base)]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/backgrounds/atlas-bg.png"
          alt=""
          className="h-full w-full object-cover transition-transform duration-300 ease-out"
          style={
            prefersReducedMotion
              ? undefined
              : {
                  transform: `translate3d(${-parallax.x * 0.6}px, ${-parallax.y * 0.6}px, 0) scale(1.03)`,
                }
          }
        />
        <div
          className="absolute inset-0"
          style={{
            background: denseOverlay
              ? "var(--atlas-overlay-dense)"
              : "var(--atlas-overlay)",
          }}
        />
      </div>

      {/* Top Telemetry Bar */}
      <header className="relative z-20 mx-3 mt-2.5 flex h-12 shrink-0 items-center justify-between gap-3 rounded-xl px-3.5 atlas-glass">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--atlas-ice)] rounded-md"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--atlas-glass-border-strong)] bg-[var(--atlas-ice-soft)] text-[var(--atlas-ice)]">
              <Compass className="h-4 w-4" />
            </span>
            <span className="font-display text-xs tracking-[0.18em] text-[var(--atlas-text-primary)]">
              CODEATLAS
            </span>
          </Link>

          <span className="hidden md:inline text-[11px] uppercase tracking-widest text-[var(--atlas-text-muted)]">
            / {breadcrumb}
          </span>
        </div>

        {/* Repository Switcher + Branch + Indexing + API + Search */}
        <div className="flex items-center gap-2 min-w-0">
          {/* Repo Switcher */}
          <div className="flex items-center gap-1.5 rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] px-2.5 py-1 text-xs">
            <FolderGit2 className="h-3.5 w-3.5 text-[var(--atlas-ice)] shrink-0" />
            <select
              aria-label="Repository switcher"
              value={activeRepo?.id ?? ""}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedRepoId(val ? Number(val) : null);
              }}
              className="max-w-[165px] truncate bg-transparent text-xs text-[var(--atlas-text-primary)] focus:outline-none"
            >
              {repos.length === 0 ? (
                <option value="" className="bg-[var(--atlas-bg-base)]">
                  No repository
                </option>
              ) : (
                repos.map((r) => (
                  <option
                    key={r.id}
                    value={r.id}
                    className="bg-[var(--atlas-bg-base)]"
                  >
                    {r.full_name}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Branch Pill */}
          {activeRepo && (
            <div className="hidden lg:flex items-center gap-1.5 rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] px-2.5 py-1 text-[11px] text-[var(--atlas-text-secondary)]">
              <GitBranch className="h-3 w-3 text-[var(--atlas-copper)]" />
              <span className="max-w-[96px] truncate">{activeRepo.selected_branch}</span>
            </div>
          )}

          {/* Indexing State Pill */}
          {activeRepo && (
            <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] px-2.5 py-1 text-[11px] uppercase tracking-wider text-[var(--atlas-ice)]">
              <span>{activeRepo.indexing_status}</span>
            </div>
          )}

          {/* API Status Pill */}
          <div
            className="flex items-center gap-1.5 rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] px-2.5 py-1 text-[11px]"
            title={desktopInfo ? `Desktop (${desktopInfo.platform})` : "Web mode"}
          >
            <Activity
              className={cn(
                "h-3 w-3",
                health?.status === "healthy"
                  ? "text-[var(--atlas-success)]"
                  : healthError
                  ? "text-[var(--atlas-risk)]"
                  : "text-[var(--atlas-copper)]"
              )}
            />
            <span className="hidden sm:inline text-[var(--atlas-text-secondary)]">
              {healthLoading
                ? "Checking"
                : health?.status === "healthy"
                ? "API Nominal"
                : "API Offline"}
            </span>
          </div>

          {/* Search (Ctrl+K) */}
          <form onSubmit={handleSearchSubmit} className="relative hidden sm:block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--atlas-text-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Jump or filter... (Ctrl+K)"
              aria-label="Global search"
              className="h-7 w-40 lg:w-48 rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] pl-8 pr-2.5 text-xs text-[var(--atlas-text-primary)] placeholder:text-[var(--atlas-text-muted)] focus:border-[var(--atlas-ice)] focus:outline-none"
            />
          </form>
        </div>
      </header>

      {/* Main Content with 450ms Page Crossfade */}
      <main
        className={cn(
          "relative z-10 flex-1 px-3 py-3",
          lockViewport ? "min-h-0 overflow-hidden" : "pb-20"
        )}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={pathname}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.99, filter: "blur(6px)" }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, filter: "blur(0px)" }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 1.01, filter: "blur(6px)" }
            }
            transition={{ duration: prefersReducedMotion ? 0.15 : 0.45, ease: "easeOut" }}
            className="h-full w-full"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom Dock */}
      <nav
        aria-label="Primary Dock"
        className={cn(
          "z-30 mx-auto mb-2.5 flex max-w-[96vw] flex-wrap items-center justify-center gap-1.5 rounded-full px-3 py-1.5 atlas-pill",
          lockViewport ? "relative shrink-0" : "fixed bottom-2 left-1/2 -translate-x-1/2"
        )}
      >
        {DOCK_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--atlas-ice)]",
                isActive
                  ? "bg-[var(--atlas-ice-soft)] text-[var(--atlas-ice)] border border-[var(--atlas-ice)]/40"
                  : "text-[var(--atlas-text-muted)] hover:text-[var(--atlas-text-primary)] border border-transparent"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{item.label}</span>
            </Link>
          );
        })}

        {showDomeControls && (
          <>
            <span
              aria-hidden="true"
              className="mx-1 h-4 w-px bg-[var(--atlas-glass-border-strong)]"
            />
            <button
              type="button"
              onClick={zoomInDome}
              aria-label="Zoom in dome"
              title="Zoom in"
              className="rounded-full p-1.5 text-[var(--atlas-text-muted)] hover:text-[var(--atlas-ice)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--atlas-ice)]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={zoomOutDome}
              aria-label="Zoom out dome"
              title="Zoom out"
              className="rounded-full p-1.5 text-[var(--atlas-text-muted)] hover:text-[var(--atlas-ice)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--atlas-ice)]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={resetDome}
              aria-label="Reset dome view"
              title="Reset view"
              className="rounded-full p-1.5 text-[var(--atlas-text-muted)] hover:text-[var(--atlas-ice)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--atlas-ice)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={toggleEdges}
              aria-label={showEdges ? "Hide import edges" : "Show import edges"}
              title={showEdges ? "Hide import edges" : "Show import edges"}
              className={cn(
                "rounded-full p-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--atlas-ice)]",
                showEdges
                  ? "text-[var(--atlas-ice)]"
                  : "text-[var(--atlas-text-muted)]"
              )}
            >
              {showEdges ? (
                <Eye className="h-3.5 w-3.5" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleDomeFullscreen}
              aria-label={domeFullscreen ? "Exit dome fullscreen" : "Fullscreen dome"}
              title={domeFullscreen ? "Exit fullscreen" : "Fullscreen dome"}
              className="rounded-full p-1.5 text-[var(--atlas-text-muted)] hover:text-[var(--atlas-copper)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--atlas-ice)]"
            >
              {domeFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </>
        )}
      </nav>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        repos={repos}
      />
    </div>
  );
}
