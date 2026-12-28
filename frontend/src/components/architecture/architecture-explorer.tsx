"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { AlertTriangle, Network, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { RepoSelector } from "@/components/shared/repo-selector";
import { GlassPanel } from "@/components/ui/glass-panel";
import {
  fetchArchitectureGraph,
  fetchKGNeighbors,
  fetchMultiLevelArchitecture,
  fetchRepositories,
  type ArchitectureViewLevel,
  type MultiLevelNode,
} from "@/lib/api";
import { cn } from "@/lib/utils";

const VIEW_LEVELS: { id: ArchitectureViewLevel; label: string }[] = [
  { id: "file", label: "Files" },
  { id: "module", label: "Modules" },
  { id: "call_graph", label: "Call Graph" },
  { id: "inheritance", label: "Inheritance" },
];

export function ArchitectureExplorer({ initialRepoId }: { initialRepoId?: number }) {
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(
    initialRepoId ?? null
  );
  const [level, setLevel] = useState<ArchitectureViewLevel>("file");
  const [searchTerm, setSearchTerm] = useState("");
  const [groupFilter, setGroupFilter] = useState("all");
  const [selectedNode, setSelectedNode] = useState<MultiLevelNode | null>(null);

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  useEffect(() => {
    if (selectedRepoId === null && repos.length > 0) {
      setSelectedRepoId(repos[0].id);
    }
  }, [repos, selectedRepoId]);

  const { data: legacyGraph } = useQuery({
    queryKey: ["architecture-graph", selectedRepoId],
    queryFn: () => fetchArchitectureGraph(selectedRepoId as number),
    enabled: selectedRepoId !== null,
  });

  const { data: levelGraph, isLoading } = useQuery({
    queryKey: ["architecture-level", selectedRepoId, level],
    queryFn: () => fetchMultiLevelArchitecture(selectedRepoId as number, level),
    enabled: selectedRepoId !== null,
  });

  const { data: neighbors } = useQuery({
    queryKey: ["kg-neighbors", selectedRepoId, selectedNode?.id],
    queryFn: () =>
      fetchKGNeighbors(selectedRepoId as number, selectedNode?.id as string),
    enabled: selectedRepoId !== null && selectedNode !== null,
  });

  const groups = useMemo(
    () =>
      Array.from(new Set((levelGraph?.nodes ?? []).map((n) => n.group))).sort(),
    [levelGraph]
  );

  const { flowNodes, flowEdges } = useMemo(() => {
    if (!levelGraph) return { flowNodes: [] as Node[], flowEdges: [] as Edge[] };

    const filtered = levelGraph.nodes.filter((n) => {
      const matchesGroup = groupFilter === "all" || n.group === groupFilter;
      const matchesSearch =
        !searchTerm.trim() ||
        n.label.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (n.file_path &&
          n.file_path.toLowerCase().includes(searchTerm.toLowerCase()));
      return matchesGroup && matchesSearch;
    });

    const visibleIds = new Set(filtered.map((n) => n.id));
    const cols = Math.max(3, Math.ceil(Math.sqrt(filtered.length)));

    const nodes: Node[] = filtered.map((n, idx) => ({
      id: n.id,
      position: { x: (idx % cols) * 235, y: Math.floor(idx / cols) * 105 },
      data: {
        label: `${n.label} (${n.kind})`,
      },
      style: {
        background: "rgba(14, 19, 34, 0.85)",
        color: "#ffffff",
        border: "1px solid rgba(143, 180, 255, 0.25)",
        borderRadius: 8,
        fontSize: 11,
        padding: "8px 12px",
        width: 205,
      },
    }));

    const edges: Edge[] = levelGraph.edges
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.weight > 1 ? `${e.weight}x` : undefined,
        animated: e.confidence === "inferred",
        style: {
          stroke:
            e.edge_type === "CALLS"
              ? "#D08A55"
              : e.edge_type === "INHERITS"
              ? "#6EE7B7"
              : "#8FB4FF",
          strokeDasharray: e.confidence === "inferred" ? "4 4" : undefined,
        },
      }));

    return { flowNodes: nodes, flowEdges: edges };
  }, [levelGraph, groupFilter, searchTerm]);

  return (
    <AppShell breadcrumb="Architecture Mapper" denseOverlay>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-base tracking-[0.14em] text-[var(--atlas-text-primary)]">
              ARCHITECTURE MAPPER
            </h1>
            <p className="text-xs text-[var(--atlas-text-muted)]">
              Multi-level Module, File, Call Graph, and Class Inheritance views from the Knowledge Graph.
            </p>
          </div>
          {!initialRepoId && (
            <RepoSelector
              repos={repos}
              selectedId={selectedRepoId}
              onChange={(id) => {
                setSelectedRepoId(id);
                setSelectedNode(null);
              }}
            />
          )}
        </div>

        {/* View Level Switcher & Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-lg p-0.5 atlas-glass text-xs">
            {VIEW_LEVELS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setLevel(v.id);
                  setGroupFilter("all");
                  setSelectedNode(null);
                }}
                className={cn(
                  "rounded-md px-3 py-1 transition-colors",
                  level === v.id
                    ? "bg-[var(--atlas-ice-soft)] text-[var(--atlas-ice)]"
                    : "text-[var(--atlas-text-muted)] hover:text-[var(--atlas-text-primary)]"
                )}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--atlas-text-muted)]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search nodes..."
              className="h-8 w-52 rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] pl-8 pr-3 text-xs text-[var(--atlas-text-primary)] placeholder:text-[var(--atlas-text-muted)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by group"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="h-8 rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] px-2.5 text-xs text-[var(--atlas-text-primary)] focus:outline-none"
          >
            <option value="all" className="bg-[var(--atlas-bg-base)]">
              All groups
            </option>
            {groups.map((g) => (
              <option key={g} value={g} className="bg-[var(--atlas-bg-base)]">
                {g}
              </option>
            ))}
          </select>

          {legacyGraph && legacyGraph.circular_dependencies.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--atlas-copper)]/40 bg-[var(--atlas-copper-soft)] px-2.5 py-1 text-[11px] text-[var(--atlas-copper)]">
              <AlertTriangle className="h-3.5 w-3.5" />
              {legacyGraph.circular_dependencies.length} circular dependency cycle(s)
            </span>
          )}
        </div>

        {/* Graph Canvas + Inspector */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <GlassPanel chamfer={false} className="lg:col-span-9 h-[62vh] overflow-hidden">
            {isLoading ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--atlas-text-muted)]">
                Loading {level} architecture graph...
              </div>
            ) : flowNodes.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center px-4">
                <Network className="h-7 w-7 text-[var(--atlas-text-muted)] mb-2" />
                <p className="text-xs font-medium text-[var(--atlas-text-primary)]">
                  No nodes in {level} view
                </p>
                <p className="mt-1 text-[11px] text-[var(--atlas-text-muted)]">
                  Index the repository to populate the shared Knowledge Graph.
                </p>
              </div>
            ) : (
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                onNodeClick={(_, node) => {
                  const found =
                    levelGraph?.nodes.find((n) => n.id === node.id) ?? null;
                  setSelectedNode(found);
                }}
                fitView
              >
                <Background color="rgba(143, 180, 255, 0.1)" gap={20} />
                <Controls />
                <MiniMap
                  style={{ background: "#0a0e1a" }}
                  nodeColor="#8FB4FF"
                />
              </ReactFlow>
            )}
          </GlassPanel>

          <GlassPanel className="lg:col-span-3 p-4 space-y-3 overflow-y-auto max-h-[62vh]">
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--atlas-text-muted)]">
              Node Inspector
            </h2>
            {selectedNode ? (
              <div className="space-y-2.5 text-xs">
                <p className="font-medium text-[var(--atlas-ice)] break-all">
                  {selectedNode.label}
                </p>
                <div className="rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] p-2.5 space-y-1 text-[11px]">
                  <p>
                    Kind:{" "}
                    <span className="text-[var(--atlas-text-primary)]">
                      {selectedNode.kind}
                    </span>
                  </p>
                  <p>
                    Group:{" "}
                    <span className="text-[var(--atlas-text-primary)]">
                      {selectedNode.group}
                    </span>
                  </p>
                  {selectedNode.file_path && (
                    <p className="truncate">
                      File:{" "}
                      <span className="text-[var(--atlas-text-primary)]">
                        {selectedNode.file_path}
                      </span>
                    </p>
                  )}
                </div>

                {neighbors && (
                  <div className="space-y-2 text-[11px]">
                    <p className="text-[10px] uppercase tracking-wider text-[var(--atlas-text-muted)]">
                      Incoming ({neighbors.incoming.length}) · Outgoing ({neighbors.outgoing.length})
                    </p>
                    {neighbors.outgoing.slice(0, 6).map((e) => (
                      <p
                        key={e.id}
                        className="truncate text-[var(--atlas-copper)]"
                      >
                        {e.edge_type} → {e.target_key}
                      </p>
                    ))}
                  </div>
                )}

                {selectedRepoId && selectedNode.file_path && (
                  <Link
                    href={`/repositories/files?id=${selectedRepoId}&path=${encodeURIComponent(
                      selectedNode.file_path
                    )}`}
                    className="inline-flex w-full items-center justify-center rounded-lg border border-[var(--atlas-ice)]/40 bg-[var(--atlas-ice-soft)] px-3 py-1.5 text-xs font-medium text-[var(--atlas-ice)] hover:bg-[var(--atlas-ice)]/20"
                  >
                    Open in Explorer
                  </Link>
                )}
              </div>
            ) : (
              <p className="text-xs text-[var(--atlas-text-muted)]">
                Click any node to inspect its Knowledge Graph neighbors and source file.
              </p>
            )}
          </GlassPanel>
        </div>
      </div>
    </AppShell>
  );
}
