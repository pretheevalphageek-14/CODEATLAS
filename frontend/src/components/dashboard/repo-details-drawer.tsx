"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { GlassPanel } from "@/components/ui/glass-panel";
import type {
  ArchitectureEdge,
  ArchitectureNode,
  BugFindingOut,
  CommitOut,
  RepositoryAnalyticsOut,
  RepositoryIntelligenceSummary,
  RepositoryOut,
  SecurityFindingOut,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type DetailsTab = "overview" | "code" | "activity" | "health";

export function RepoDetailsDrawer({
  open,
  onClose,
  repo,
  intelligence,
  analytics,
  nodes,
  edges,
  cycles,
  commits,
  languages,
  bugs,
  security,
}: {
  open: boolean;
  onClose: () => void;
  repo: RepositoryOut | null;
  intelligence: RepositoryIntelligenceSummary | undefined;
  analytics: RepositoryAnalyticsOut | undefined;
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
  cycles: { cycle: string[] }[];
  commits: CommitOut[];
  languages: Record<string, number>;
  bugs: BugFindingOut[];
  security: SecurityFindingOut[];
}) {
  const [tab, setTab] = useState<DetailsTab>("overview");

  const largestFiles = useMemo(
    () => [...nodes].sort((a, b) => b.line_count - a.line_count).slice(0, 6),
    [nodes]
  );

  const mostConnected = useMemo(() => {
    const deg = new Map<string, number>();
    for (const e of edges) {
      deg.set(e.source, (deg.get(e.source) ?? 0) + 1);
      deg.set(e.target, (deg.get(e.target) ?? 0) + 1);
    }
    return [...nodes]
      .map((n) => ({ path: n.id, count: deg.get(n.id) ?? 0 }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [nodes, edges]);

  const commitsByDay = useMemo(() => {
    const groups = new Map<string, CommitOut[]>();
    for (const c of commits) {
      const day = new Date(c.committed_at).toLocaleDateString();
      const list = groups.get(day) ?? [];
      list.push(c);
      groups.set(day, list);
    }
    return Array.from(groups.entries());
  }, [commits]);

  const authorCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of commits) {
      const name = c.author_login ? `@${c.author_login}` : c.author_name;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [commits]);

  if (!open || !repo) return null;

  const totalLangBytes = Object.values(languages).reduce((s, n) => s + n, 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/55" onClick={onClose} />
      <GlassPanel
        chamfer={false}
        className="relative z-10 flex h-full w-full max-w-lg flex-col rounded-none border-l border-[var(--atlas-glass-border-strong)] p-5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--atlas-glass-border)] pb-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[var(--atlas-ice)]">
              Repository Details
            </p>
            <h2 className="font-display mt-0.5 truncate text-sm text-[var(--atlas-text-primary)]">
              {repo.full_name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close repository details"
            className="rounded-lg p-1.5 text-[var(--atlas-text-muted)] hover:text-[var(--atlas-text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-3 flex gap-1.5 border-b border-[var(--atlas-glass-border)] pb-2.5">
          {(["overview", "code", "activity", "health"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn(
                "rounded-lg px-3 py-1 text-xs capitalize transition-colors",
                tab === t
                  ? "bg-[var(--atlas-ice-soft)] text-[var(--atlas-ice)] border border-[var(--atlas-ice)]/40"
                  : "text-[var(--atlas-text-muted)] hover:text-[var(--atlas-text-primary)]"
              )}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1 text-xs">
          {tab === "overview" && (
            <div className="space-y-3">
              <p className="text-[var(--atlas-text-secondary)]">
                {repo.description || "No description provided."}
              </p>
              <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                {[
                  ["Owner", repo.owner],
                  [
                    "Source",
                    repo.source_type === "local"
                      ? repo.local_path || "Local"
                      : "GitHub",
                  ],
                  ["Visibility", repo.is_private ? "Private" : "Public"],
                  ["Default Branch", repo.default_branch],
                  ["Selected Branch", repo.selected_branch],
                  ["Stars / Forks", `${repo.stars_count} / ${repo.forks_count}`],
                  ["Open Issues", String(repo.open_issues_count)],
                  ["Created", new Date(repo.created_at).toLocaleDateString()],
                  ["Updated", new Date(repo.updated_at).toLocaleDateString()],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] p-2.5"
                  >
                    <p className="text-[10px] uppercase tracking-wider text-[var(--atlas-text-muted)]">
                      {label}
                    </p>
                    <p className="mt-0.5 truncate text-[var(--atlas-text-primary)]">
                      {val}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "code" && (
            <div className="space-y-4">
              <p className="text-[10px] text-[var(--atlas-text-muted)]">
                Capped telemetry: architecture graph up to 150 files; chunk &amp; dependency queries up to 100 rows.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  ["Total Lines", String(analytics?.total_lines ?? 0)],
                  ["Indexed Files", String(intelligence?.indexed_files ?? 0)],
                  ["AST Chunks", String(intelligence?.total_chunks ?? 0)],
                  ["Dependencies", String(intelligence?.total_dependencies ?? 0)],
                  [
                    "Avg Lines / Symbol",
                    String(analytics?.avg_lines_per_symbol ?? 0),
                  ],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] p-2.5"
                  >
                    <p className="text-[10px] text-[var(--atlas-text-muted)]">{k}</p>
                    <p className="font-display text-sm text-[var(--atlas-ice)]">{v}</p>
                  </div>
                ))}
              </div>

              <div>
                <p className="mb-1.5 text-[10px] uppercase tracking-wider text-[var(--atlas-text-muted)]">
                  Language Share
                </p>
                <div className="space-y-1">
                  {Object.entries(languages).slice(0, 6).map(([lang, bytes]) => (
                    <div key={lang} className="flex justify-between text-[11px]">
                      <span>{lang}</span>
                      <span className="text-[var(--atlas-ice)]">
                        {totalLangBytes > 0
                          ? `${((bytes / totalLangBytes) * 100).toFixed(1)}%`
                          : "0%"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[10px] uppercase tracking-wider text-[var(--atlas-text-muted)]">
                  Largest Files (from 150-file graph)
                </p>
                <div className="space-y-1">
                  {largestFiles.map((f) => (
                    <div key={f.id} className="flex justify-between gap-2 text-[11px]">
                      <span className="truncate text-[var(--atlas-text-secondary)]">
                        {f.id}
                      </span>
                      <span className="shrink-0 text-[var(--atlas-ice)]">
                        {f.line_count}L
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[10px] uppercase tracking-wider text-[var(--atlas-text-muted)]">
                  Most Connected Files (from 150-file graph)
                </p>
                <div className="space-y-1">
                  {mostConnected.map((f) => (
                    <div key={f.path} className="flex justify-between gap-2 text-[11px]">
                      <span className="truncate text-[var(--atlas-text-secondary)]">
                        {f.path}
                      </span>
                      <span className="shrink-0 text-[var(--atlas-copper)]">
                        {f.count} edges
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "activity" && (
            <div className="space-y-4">
              <p className="text-[10px] text-[var(--atlas-text-muted)]">
                Grouped from the loaded recent commits ({commits.length} commits).
              </p>

              {authorCounts.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[10px] uppercase tracking-wider text-[var(--atlas-text-muted)]">
                    Authors (loaded commits)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {authorCounts.map(([author, count]) => (
                      <span
                        key={author}
                        className="rounded border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] px-2 py-0.5 text-[11px]"
                      >
                        {author} ({count})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {commitsByDay.length === 0 ? (
                <p className="text-[var(--atlas-text-muted)]">
                  No commits loaded for this repository.
                </p>
              ) : (
                commitsByDay.map(([day, list]) => (
                  <div key={day} className="space-y-1.5">
                    <p className="text-[10px] uppercase tracking-wider text-[var(--atlas-ice)]">
                      {day}
                    </p>
                    {list.map((c) => (
                      <div
                        key={c.sha}
                        className="rounded border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] p-2 text-[11px]"
                      >
                        <p className="text-[var(--atlas-text-primary)]">{c.message}</p>
                        <p className="text-[10px] text-[var(--atlas-text-muted)]">
                          {c.sha.slice(0, 7)} · {c.author_name}
                        </p>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "health" && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] p-3">
                <p className="text-[10px] uppercase tracking-wider text-[var(--atlas-text-muted)]">
                  Health Score
                </p>
                <p className="font-display mt-1 text-2xl text-[var(--atlas-ice)]">
                  {analytics?.health_score !== null && analytics?.health_score !== undefined
                    ? `${analytics.health_score}%`
                    : "N/A"}
                </p>
                {analytics?.health_formula && (
                  <p className="mt-1.5 font-mono text-[10px] text-[var(--atlas-text-muted)]">
                    Formula: {analytics.health_formula}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                <div className="rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] p-2.5">
                  <p className="text-[10px] text-[var(--atlas-text-muted)]">
                    Bugs ({bugs.length})
                  </p>
                  {Object.entries(analytics?.bug_counts_by_severity ?? {}).map(
                    ([sev, n]) => (
                      <p key={sev}>
                        {sev}: {n}
                      </p>
                    )
                  )}
                </div>
                <div className="rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] p-2.5">
                  <p className="text-[10px] text-[var(--atlas-text-muted)]">
                    Security ({security.length})
                  </p>
                  {Object.entries(analytics?.security_counts_by_severity ?? {}).map(
                    ([sev, n]) => (
                      <p key={sev}>
                        {sev}: {n}
                      </p>
                    )
                  )}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[10px] uppercase tracking-wider text-[var(--atlas-text-muted)]">
                  Circular Dependency Chains ({cycles.length})
                </p>
                {cycles.length === 0 ? (
                  <p className="text-[var(--atlas-text-muted)]">
                    No circular dependencies detected.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {cycles.map((c, idx) => (
                      <p
                        key={idx}
                        className="rounded border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] p-2 font-mono text-[10px] text-[var(--atlas-copper)]"
                      >
                        {c.cycle.join(" → ")}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </GlassPanel>
    </div>
  );
}
