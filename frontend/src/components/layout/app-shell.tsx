"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Bug,
  ChevronDown,
  ChevronRight,
  Compass,
  FileText,
  FolderGit2,
  GitPullRequest,
  LayoutDashboard,
  Menu,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldAlert,
  User,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { StartupSplash } from "@/components/layout/startup-splash";
import { fetchSystemHealth } from "@/lib/api";
import {
  getDesktopRuntimeInfo,
  isTauriRuntime,
  type DesktopRuntimeInfo,
} from "@/lib/desktop";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/store/ui-store";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  phase?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Repositories", href: "/repositories", icon: FolderGit2, phase: "P2" },
  { label: "AI Assistant", href: "/assistant", icon: Bot, phase: "P5" },
  { label: "Architecture", href: "/architecture", icon: Network, phase: "P6" },
  { label: "Code Reviews", href: "/code-reviews", icon: GitPullRequest, phase: "P7" },
  { label: "Bug Detection", href: "/bugs", icon: Bug, phase: "P7" },
  { label: "Security", href: "/security", icon: ShieldAlert, phase: "P8" },
  { label: "Documentation", href: "/documentation", icon: FileText, phase: "P8" },
  { label: "Analytics", href: "/analytics", icon: BarChart3, phase: "P9" },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function AppShell({
  children,
  breadcrumb = "Overview",
}: {
  children: ReactNode;
  breadcrumb?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const {
    sidebarCollapsed,
    mobileMenuOpen,
    activeWorkspace,
    toggleSidebar,
    setMobileMenuOpen,
  } = useUIStore();

  const [desktopInfo, setDesktopInfo] = useState<DesktopRuntimeInfo | null>(null);

  useEffect(() => {
    getDesktopRuntimeInfo().then(setDesktopInfo);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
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

  const { data: health, isError, isLoading } = useQuery({
    queryKey: ["system-health"],
    queryFn: fetchSystemHealth,
    refetchInterval: 30_000,
  });

  const renderNavLinks = (collapsed: boolean) => (
    <nav className="flex-1 space-y-1 px-2 py-3" aria-label="Primary Navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          pathname === item.href ||
          (item.href !== "/dashboard" && pathname.startsWith(item.href));

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileMenuOpen(false)}
            title={collapsed ? item.label : undefined}
            className={cn(
              "group flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors",
              isActive
                ? "bg-[#3b82f6]/12 text-blue-400 border border-blue-500/25"
                : "text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-100 border border-transparent"
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  isActive ? "text-blue-400" : "text-zinc-400 group-hover:text-zinc-200"
                )}
              />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </div>
            {!collapsed && item.phase && (
              <span className="rounded bg-zinc-800/80 px-1.5 py-0.5 text-[10px] font-mono text-zinc-500">
                {item.phase}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[#09090b] text-zinc-100">
      <StartupSplash />
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden md:flex flex-col border-r border-[#262830] bg-[#0f1014] transition-all duration-200 shrink-0",
          sidebarCollapsed ? "w-16" : "w-60"
        )}
      >
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between border-b border-[#262830] px-3">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-500/15 border border-blue-500/30 text-blue-400">
              <Compass className="h-4 w-4" />
            </div>
            {!sidebarCollapsed && (
              <div className="flex flex-col leading-none">
                <span className="text-sm font-semibold tracking-tight text-zinc-100">
                  CODEATLAS
                </span>
                <span className="text-[10px] text-zinc-500 mt-0.5">
                  Code Intelligence
                </span>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded p-1 text-zinc-500 hover:bg-zinc-800/60 hover:text-zinc-200 transition-colors"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Workspace Selector */}
        {!sidebarCollapsed && (
          <div className="border-b border-[#262830] p-3">
            <button
              type="button"
              className="flex w-full items-center justify-between rounded-md border border-[#262830] bg-[#16181d] px-2.5 py-1.5 text-left text-xs text-zinc-300 hover:border-zinc-700 transition-colors"
            >
              <span className="truncate font-medium">{activeWorkspace}</span>
              <ChevronDown className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
            </button>
          </div>
        )}

        {renderNavLinks(sidebarCollapsed)}

        {/* Sidebar Footer */}
        <div className="border-t border-[#262830] p-3">
          <div
            className={cn(
              "flex items-center gap-2 rounded-md border border-[#262830] bg-[#16181d] px-2.5 py-2",
              sidebarCollapsed && "justify-center px-0"
            )}
          >
            <Activity
              className={cn(
                "h-3.5 w-3.5 shrink-0",
                health?.status === "healthy"
                  ? "text-emerald-400"
                  : isError
                  ? "text-rose-400"
                  : "text-amber-400"
              )}
            />
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-medium text-zinc-300">
                  {isLoading
                    ? "Checking API..."
                    : health?.status === "healthy"
                    ? "API Connected"
                    : "API Offline"}
                </p>
                <p className="truncate text-[10px] font-mono text-zinc-500">
                  {desktopInfo
                    ? `Desktop · ${desktopInfo.platform}`
                    : health
                    ? `v${health.version} · ${health.phase}`
                    : "localhost:8000"}
                </p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-[#262830] bg-[#0f1014]">
            <div className="flex h-14 items-center justify-between border-b border-[#262830] px-4">
              <span className="text-sm font-semibold tracking-tight text-zinc-100">
                CODEATLAS
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="rounded p-1 text-zinc-400 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavLinks(false)}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex flex-1 flex-col min-w-0 bg-[#111216]">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#262830] bg-[#0f1014]/90 px-4 backdrop-blur-sm lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Breadcrumb */}
            <div className="flex items-center gap-1.5 text-xs text-zinc-400 truncate">
              <span className="text-zinc-500">CODEATLAS</span>
              <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />
              <span className="font-medium text-zinc-200 truncate">{breadcrumb}</span>
            </div>
          </div>

          {/* Search + Context + Controls */}
          <div className="flex items-center gap-2.5">
            {/* Global Search */}
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                ref={searchInputRef}
                type="text"
                readOnly
                placeholder="Search symbols, files, repos... (⌘K)"
                className="h-8 w-56 lg:w-72 rounded-md border border-[#262830] bg-[#16181d] pl-8 pr-3 text-xs text-zinc-300 placeholder:text-zinc-500 focus:border-blue-500/50 focus:outline-none"
              />
            </div>

            {/* Repository Context Selector */}
            <div className="hidden lg:flex items-center gap-2 rounded-md border border-[#262830] bg-[#16181d] px-2.5 py-1.5 text-xs text-zinc-400">
              <FolderGit2 className="h-3.5 w-3.5 text-zinc-500" />
              <span>No repository selected</span>
              <ChevronDown className="h-3 w-3 text-zinc-600" />
            </div>

            {/* Live Backend Status Pill */}
            <div
              className={cn(
                "flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium",
                health?.status === "healthy"
                  ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
                  : isError
                  ? "border-rose-500/25 bg-rose-500/10 text-rose-400"
                  : "border-zinc-700 bg-zinc-800/50 text-zinc-400"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  health?.status === "healthy"
                    ? "bg-emerald-400"
                    : isError
                    ? "bg-rose-400"
                    : "bg-amber-400"
                )}
              />
              <span className="hidden sm:inline">
                {isLoading
                  ? "Checking..."
                  : health?.status === "healthy"
                  ? "Backend Healthy"
                  : "Backend Offline"}
              </span>
            </div>

            <button
              type="button"
              aria-label="Notifications"
              className="rounded-md border border-[#262830] bg-[#16181d] p-1.5 text-zinc-400 hover:text-zinc-100 transition-colors"
            >
              <Bell className="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="User profile"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#262830] bg-[#16181d] text-zinc-400 hover:text-zinc-100 transition-colors"
            >
              <User className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6">{children}</main>

        {/* Desktop Status Bar */}
        <footer className="flex h-7 items-center justify-between border-t border-[#262830] bg-[#0f1014] px-4 text-[10px] font-mono text-zinc-500">
          <div className="flex items-center gap-3">
            <span>{desktopInfo ? `CODEATLAS Desktop (${desktopInfo.platform})` : "CODEATLAS Web"}</span>
            <span>·</span>
            <span>{activeWorkspace}</span>
          </div>
          <div className="hidden sm:flex items-center gap-3">
            <span>Ctrl+K Search</span>
            <span>·</span>
            <span>Ctrl+1..8 Navigate</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
