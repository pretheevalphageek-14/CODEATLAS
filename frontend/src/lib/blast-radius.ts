import type {
  ArchitectureEdge,
  ArchitectureNode,
  BugFindingOut,
  SecurityFindingOut,
} from "@/lib/api";

export interface BlastRadiusResult {
  targetFile: string;
  affectedFiles: string[];
  affectedCount: number;
  totalMappedFiles: number;
  percentage: number;
  hops: {
    1: string[];
    2: string[];
    3: string[];
  };
  hopByFile: Record<string, 1 | 2 | 3>;
  overlappingBugs: BugFindingOut[];
  overlappingSecurity: SecurityFindingOut[];
  overlappingCycles: string[][];
}

/**
 * Compute reverse-import blast radius up to `maxHops` (default 3) using cycle-safe BFS.
 *
 * Edge semantics: `edge.source` imports `edge.target`.
 * Reverse walk: if `target` changes, `source` (and files importing `source`) may break.
 */
export function computeBlastRadius(
  targetFile: string,
  nodes: ArchitectureNode[],
  edges: ArchitectureEdge[],
  bugs: BugFindingOut[] = [],
  security: SecurityFindingOut[] = [],
  cycles: { cycle: string[] }[] = [],
  maxHops = 3
): BlastRadiusResult {
  const reverseAdj = new Map<string, string[]>();
  for (const edge of edges) {
    const list = reverseAdj.get(edge.target) ?? [];
    list.push(edge.source);
    reverseAdj.set(edge.target, list);
  }

  const visited = new Set<string>([targetFile]);
  const hops: { 1: string[]; 2: string[]; 3: string[] } = { 1: [], 2: [], 3: [] };
  const hopByFile: Record<string, 1 | 2 | 3> = {};

  let frontier: string[] = [targetFile];
  for (let hop = 1; hop <= Math.min(3, maxHops); hop += 1) {
    const nextFrontier: string[] = [];
    for (const current of frontier) {
      const importers = reverseAdj.get(current) ?? [];
      for (const imp of importers) {
        if (!visited.has(imp)) {
          visited.add(imp);
          const hopKey = hop as 1 | 2 | 3;
          hops[hopKey].push(imp);
          hopByFile[imp] = hopKey;
          nextFrontier.push(imp);
        }
      }
    }
    frontier = nextFrontier;
    if (frontier.length === 0) break;
  }

  const affectedFiles = [...hops[1], ...hops[2], ...hops[3]];
  const totalMappedFiles = nodes.length;
  const percentage =
    totalMappedFiles > 0
      ? Math.round((affectedFiles.length / totalMappedFiles) * 1000) / 10
      : 0;

  const scopeSet = new Set<string>([targetFile, ...affectedFiles]);

  const overlappingBugs = bugs.filter((b) => scopeSet.has(b.file_path));
  const overlappingSecurity = security.filter((s) => scopeSet.has(s.file_path));
  const overlappingCycles = cycles
    .map((c) => c.cycle)
    .filter((cycle) => cycle.some((file) => scopeSet.has(file)));

  return {
    targetFile,
    affectedFiles,
    affectedCount: affectedFiles.length,
    totalMappedFiles,
    percentage,
    hops,
    hopByFile,
    overlappingBugs,
    overlappingSecurity,
    overlappingCycles,
  };
}

export interface TourStop {
  filePath: string;
  label: string;
  symbolCount: number;
  importers: string[];
  connectionCount: number;
}

/**
 * Return up to `limit` most-connected files for the Guided Tour using real graph data.
 */
export function getTopConnectedFiles(
  nodes: ArchitectureNode[],
  edges: ArchitectureEdge[],
  limit = 5
): TourStop[] {
  const importersByFile = new Map<string, string[]>();
  const degreeByFile = new Map<string, number>();

  for (const edge of edges) {
    const imps = importersByFile.get(edge.target) ?? [];
    imps.push(edge.source);
    importersByFile.set(edge.target, imps);
    degreeByFile.set(edge.target, (degreeByFile.get(edge.target) ?? 0) + 1);
    degreeByFile.set(edge.source, (degreeByFile.get(edge.source) ?? 0) + 1);
  }

  return [...nodes]
    .map((n) => ({
      filePath: n.id,
      label: n.label,
      symbolCount: n.symbol_count,
      importers: importersByFile.get(n.id) ?? [],
      connectionCount: degreeByFile.get(n.id) ?? 0,
    }))
    .sort(
      (a, b) =>
        b.connectionCount - a.connectionCount || b.symbolCount - a.symbolCount
    )
    .slice(0, limit);
}
