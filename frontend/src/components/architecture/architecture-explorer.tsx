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
import {
  fetchArchitectureGraph,
  fetchRepositories,
  type ArchitectureNode,
} from "@/lib/api";

export function ArchitectureExplorer({ initialRepoId }: { initialRepoId?: number }) {
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(
    initialRepoId ?? null
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [selectedNode, setSelectedNode] = useState<ArchitectureNode | null>(null);

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  useEffect(() => {
    if (selectedRepoId === null && repos.length > 0) {
      setSelectedRepoId(repos[0].id);
    }
  }, [repos, selectedRepoId]);

  const { data: graph, isLoading } = useQuery({
    queryKey: ["architecture-graph", selectedRepoId],
    queryFn: () => fetchArchitectureGraph(selectedRepoId as number),
    enabled: selectedRepoId !== null,
  });

  const { flowNodes, flowEdges } = useMemo(() => {
    if (!graph) return { flowNodes: [] as Node[], flowEdges: [] as Edge[] };

    const filtered = graph.nodes.filter((n) => {
      const matchesMod = moduleFilter === "all" || n.module === moduleFilter;
      const matchesSearch =
        !searchTerm.trim() ||
        n.id.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesMod && matchesSearch;
    });

    const visibleIds = new Set(filtered.map((n) => n.id));
    const cols = 4;

    const nodes: Node[] = filtered.map((n, idx) => ({
      id: n.id,
      position: { x: (idx % cols) * 240, y: Math.floor(idx / cols) * 110 },
      data: {
        label: `${n.label} (${n.language})`,
      },
      style: {
        background: "#16181d",
        color: "#e4e4e7",
        border: "1px solid #323540",
        borderRadius: 6,
        fontSize: 11,
        padding: "8px 12px",
        width: 200,
      },
    }));

    const edges: Edge[] = graph.edges
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        animated: e.relationship === "inferred",
        style: {
          stroke: e.relationship === "direct" ? "#3b82f6" : "#8b5cf6",
          strokeDasharray: e.relationship === "inferred" ? "4 4" : undefined,
        },
      }));

    return { flowNodes: nodes, flowEdges: edges };
  }, [graph, moduleFilter, searchTerm]);

  return (
    <AppShell breadcrumb="Architecture Mapper">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-zinc-100">
              AI Architecture Mapper
            </h1>
            <p className="text-xs text-zinc-400">
              Interactive dependency graph with direct vs. inferred edges and cycle detection.
            </p>
          </div>
          {!initialRepoId && (
            <RepoSelector
              repos={repos}
              selectedId={selectedRepoId}
              onChange={setSelectedRepoId}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search nodes..."
              className="h-8 w-56 rounded-md border border-[#262830] bg-[#16181d] pl-8 pr-3 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by module"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="h-8 rounded-md border border-[#262830] bg-[#16181d] px-2.5 text-xs text-zinc-200 focus:outline-none"
          >
            <option value="all">All modules</option>
            {(graph?.modules || []).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          {graph && graph.circular_dependencies.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              {graph.circular_dependencies.length} circular dependency cycle(s)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-9 h-[64vh] rounded-lg border border-[#262830] bg-[#0d0e12] overflow-hidden">
            {isLoading ? (
              <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                Building architecture graph...
              </div>
            ) : flowNodes.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center px-4">
                <Network className="h-7 w-7 text-zinc-600 mb-2" />
                <p className="text-xs font-medium text-zinc-300">
                  No architecture nodes available
                </p>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Index the repository first to extract files and import dependencies.
                </p>
              </div>
            ) : (
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                onNodeClick={(_, node) => {
                  const found = graph?.nodes.find((n) => n.id === node.id) ?? null;
                  setSelectedNode(found);
                }}
                fitView
              >
                <Background color="#262830" gap={20} />
                <Controls />
                <MiniMap
                  style={{ background: "#16181d" }}
                  nodeColor="#3b82f6"
                />
              </ReactFlow>
            )}
          </div>

          <div className="lg:col-span-3 rounded-lg border border-[#262830] bg-[#16181d] p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Node Inspector
            </h2>
            {selectedNode ? (
              <div className="space-y-2.5 text-xs">
                <p className="font-mono text-blue-400 break-all">
                  {selectedNode.id}
                </p>
                <div className="rounded border border-[#262830] bg-[#111216] p-2.5 space-y-1 text-[11px]">
                  <p>Module: <span className="text-zinc-200">{selectedNode.module}</span></p>
                  <p>Language: <span className="text-zinc-200">{selectedNode.language}</span></p>
                  <p>Lines: <span className="text-zinc-200">{selectedNode.line_count}</span></p>
                  <p>AST Symbols: <span className="text-zinc-200">{selectedNode.symbol_count}</span></p>
                </div>
                {selectedRepoId && (
                  <Link
                    href={`/repositories/files?id=${selectedRepoId}`}
                    className="inline-flex w-full items-center justify-center rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
                  >
                    Open in Explorer
                  </Link>
                )}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">
                Click any node in the graph to inspect its module, language, and symbol count.
              </p>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
