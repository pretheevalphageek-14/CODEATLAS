import { describe, expect, it } from "vitest";
import { computeBlastRadius, getTopConnectedFiles } from "@/lib/blast-radius";
import type { ArchitectureEdge, ArchitectureNode } from "@/lib/api";

const makeNode = (id: string, symbolCount = 2): ArchitectureNode => ({
  id,
  label: id.split("/").pop() || id,
  module: id.split("/")[0] || "root",
  language: "TypeScript",
  line_count: 50,
  symbol_count: symbolCount,
});

const makeEdge = (source: string, target: string): ArchitectureEdge => ({
  id: `${source}->${target}`,
  source,
  target,
  relationship: "direct",
  label: "import",
});

describe("computeBlastRadius", () => {
  it("walks reverse import edges up to 3 hops without duplicating nodes", () => {
    const nodes = [
      makeNode("a.ts"),
      makeNode("b.ts"),
      makeNode("c.ts"),
      makeNode("d.ts"),
      makeNode("e.ts"),
    ];
    // e -> d -> c -> b -> a (each imports the next)
    const edges = [
      makeEdge("b.ts", "a.ts"),
      makeEdge("c.ts", "b.ts"),
      makeEdge("d.ts", "c.ts"),
      makeEdge("e.ts", "d.ts"),
    ];

    const result = computeBlastRadius("a.ts", nodes, edges);
    expect(result.hops[1]).toEqual(["b.ts"]);
    expect(result.hops[2]).toEqual(["c.ts"]);
    expect(result.hops[3]).toEqual(["d.ts"]);
    // 4th hop e.ts is outside 3-hop window
    expect(result.affectedCount).toBe(3);
    expect(result.percentage).toBe(60);
  });

  it("handles circular import cycles safely without infinite loops", () => {
    const nodes = [makeNode("x.py"), makeNode("y.py"), makeNode("z.py")];
    const edges = [
      makeEdge("y.py", "x.py"),
      makeEdge("z.py", "y.py"),
      makeEdge("x.py", "z.py"),
    ];

    const result = computeBlastRadius(
      "x.py",
      nodes,
      edges,
      [],
      [],
      [{ cycle: ["x.py", "z.py", "y.py", "x.py"] }]
    );

    expect(result.hops[1]).toEqual(["y.py"]);
    expect(result.hops[2]).toEqual(["z.py"]);
    expect(result.hops[3]).toEqual([]);
    expect(result.affectedCount).toBe(2);
    expect(result.overlappingCycles).toHaveLength(1);
  });

  it("ranks top connected files for Guided Tour", () => {
    const nodes = [makeNode("core.ts", 5), makeNode("a.ts"), makeNode("b.ts")];
    const edges = [makeEdge("a.ts", "core.ts"), makeEdge("b.ts", "core.ts")];
    const stops = getTopConnectedFiles(nodes, edges, 5);
    expect(stops[0].filePath).toBe("core.ts");
    expect(stops[0].importers).toEqual(["a.ts", "b.ts"]);
  });
});
