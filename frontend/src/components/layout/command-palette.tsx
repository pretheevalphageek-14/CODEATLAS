"use client";

import { useRouter } from "next/navigation";
import { Command, FolderGit2, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { type RepositoryOut } from "@/lib/api";
import { useUIStore } from "@/store/ui-store";

interface PaletteAction {
  id: string;
  label: string;
  group: string;
  href?: string;
  repoId?: number;
}

const ROUTE_ACTIONS: PaletteAction[] = [
  { id: "nav-home", label: "Home / Welcome", group: "Navigation", href: "/" },
  { id: "nav-dashboard", label: "Overview Telemetry", group: "Navigation", href: "/dashboard" },
  { id: "nav-workspaces", label: "Workspaces Manager", group: "Navigation", href: "/workspaces" },
  { id: "nav-repos", label: "Repositories", group: "Navigation", href: "/repositories" },
  { id: "nav-arch", label: "Architecture Explorer", group: "Navigation", href: "/architecture" },
  { id: "nav-studio", label: "Reverse Engineering Studio", group: "Navigation", href: "/reverse-engineering" },
  { id: "nav-behavior", label: "Behavioral & Execution Intelligence", group: "Navigation", href: "/behavioral" },
  { id: "nav-agents", label: "Autonomous AI Agents", group: "Navigation", href: "/agents" },
  { id: "nav-testing", label: "Automated Testing & Refactoring", group: "Navigation", href: "/testing" },
  { id: "nav-code-intel", label: "Code Intelligence (Duplicates & Dead Code)", group: "Navigation", href: "/code-intelligence" },
  { id: "nav-perf", label: "Performance & Query Analyzer", group: "Navigation", href: "/performance" },
  { id: "nav-api", label: "API Explorer & OpenAPI", group: "Navigation", href: "/api-explorer" },
  { id: "nav-db", label: "Database Intelligence", group: "Navigation", href: "/database" },
  { id: "nav-git", label: "Git Intelligence & Changelog", group: "Navigation", href: "/git" },
  { id: "nav-history", label: "Codebase History (Time Machine)", group: "Navigation", href: "/history" },
  { id: "nav-compare", label: "Project Comparison", group: "Navigation", href: "/compare" },
  { id: "nav-assistant", label: "AI Codebase Assistant", group: "Navigation", href: "/assistant" },
  { id: "nav-bugs", label: "Bug Detection", group: "Navigation", href: "/bugs" },
  { id: "nav-reviews", label: "Code Reviews", group: "Navigation", href: "/code-reviews" },
  { id: "nav-security", label: "Security Intelligence Center", group: "Navigation", href: "/security" },
  { id: "nav-docs", label: "Documentation Center", group: "Navigation", href: "/documentation" },
  { id: "nav-analytics", label: "Developer Analytics", group: "Navigation", href: "/analytics" },
  { id: "nav-settings", label: "Settings", group: "Navigation", href: "/settings" },
];

export function CommandPalette({
  open,
  onClose,
  repos,
}: {
  open: boolean;
  onClose: () => void;
  repos: RepositoryOut[];
}) {
  const router = useRouter();
  const { setSelectedRepoId } = useUIStore();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const actions = useMemo(() => {
    const repoActions: PaletteAction[] = repos.map((r) => ({
      id: `repo-${r.id}`,
      label: `Switch Repository: ${r.full_name}`,
      group: "Repositories",
      repoId: r.id,
    }));
    const all = [...ROUTE_ACTIONS, ...repoActions];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
    );
  }, [query, repos]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  if (!open) return null;

  const execute = (action: PaletteAction | undefined) => {
    if (!action) return;
    if (action.repoId !== undefined) {
      setSelectedRepoId(action.repoId);
    } else if (action.href) {
      router.push(action.href);
    }
    setQuery("");
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 pt-24 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-white/15 bg-[#0c0f17]/95 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-white/10 px-3.5 py-2.5">
          <Command className="h-4 w-4 text-[var(--atlas-ice)]" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => Math.min(actions.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                execute(actions[activeIndex]);
              }
            }}
            placeholder="Jump to workspace, module, or switch repository..."
            className="flex-1 bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded p-1 text-zinc-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {actions.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-500">
              <Search className="h-3.5 w-3.5" /> No matching commands
            </div>
          ) : (
            actions.map((action, idx) => (
              <button
                key={action.id}
                type="button"
                onClick={() => execute(action)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                  idx === activeIndex
                    ? "bg-blue-500/20 text-white"
                    : "text-zinc-300 hover:bg-white/5"
                }`}
              >
                <span className="flex items-center gap-2">
                  {action.repoId !== undefined && (
                    <FolderGit2 className="h-3.5 w-3.5 text-[var(--atlas-copper)]" />
                  )}
                  {action.label}
                </span>
                <span className="font-mono text-[10px] uppercase text-zinc-500">
                  {action.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
