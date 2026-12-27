"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ArchitectureEdge, ArchitectureNode } from "@/lib/api";
import type { BlastRadiusResult } from "@/lib/blast-radius";
import type { ArtMode } from "@/store/ui-store";

export interface RepoArtCanvasHandle {
  exportPng: () => string | null;
}

interface DomeNodeSeed {
  node: ArchitectureNode;
  theta: number;
  phi: number;
  radiusScale: number;
  size: number;
  color: string;
  moduleIdx: number;
  moduleCount: number;
  depth: number;
  degree: number;
  randVal: number;
}

interface ProjectedNode {
  id: string;
  x: number;
  y: number;
  z: number;
  r: number;
  towerH: number;
  windows: number;
  node: ArchitectureNode;
  color: string;
}

const LANG_COLORS: Record<string, string> = {
  TypeScript: "#8FB4FF",
  TSX: "#A5C4FF",
  JavaScript: "#FACC15",
  JSX: "#FDE047",
  Python: "#6EE7B7",
  Rust: "#D08A55",
  Go: "#67E8F9",
  CSS: "#C4B5FD",
  JSON: "#9BA3B8",
  Markdown: "#E2E8F0",
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const RepoDomeCanvas = forwardRef<
  RepoArtCanvasHandle,
  {
    repoId: number | null;
    artMode: ArtMode;
    nodes: ArchitectureNode[];
    edges: ArchitectureEdge[];
    zoom: number;
    showEdges: boolean;
    resetNonce: number;
    selectedFile: string | null;
    blastRadius: BlastRadiusResult | null;
    tourFocusFile: string | null;
    introActive: boolean;
    onSelectFile: (filePath: string | null) => void;
  }
>(function RepoDomeCanvas(
  {
    repoId,
    artMode,
    nodes,
    edges,
    zoom,
    showEdges,
    resetNonce,
    selectedFile,
    blastRadius,
    tourFocusFile,
    introActive,
    onSelectFile,
  },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const projectedRef = useRef<ProjectedNode[]>([]);
  const prevPositionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const morphStartRef = useRef<number>(0);
  const prevModeRef = useRef<ArtMode>(artMode);
  const switchStartRef = useRef<number>(0);
  const prevRepoRef = useRef<number | null>(repoId);
  const introStartRef = useRef<number>(performance.now());
  const angleRef = useRef(0);
  const rippleRef = useRef(0);
  const panRef = useRef({ x: 0, y: 0 });
  const [hovered, setHovered] = useState<{
    x: number;
    y: number;
    node: ArchitectureNode;
  } | null>(null);

  useImperativeHandle(ref, () => ({
    exportPng: () => canvasRef.current?.toDataURL("image/png") ?? null,
  }));

  const seeds = useMemo<DomeNodeSeed[]>(() => {
    if (nodes.length === 0) return [];
    const rand = mulberry32((repoId ?? 1) * 9973 + 17);
    const modules = Array.from(new Set(nodes.map((n) => n.module))).sort();
    const moduleIndexMap = new Map<string, number>();
    modules.forEach((m, idx) => moduleIndexMap.set(m, idx));

    const degMap = new Map<string, number>();
    for (const e of edges) {
      degMap.set(e.source, (degMap.get(e.source) ?? 0) + 1);
      degMap.set(e.target, (degMap.get(e.target) ?? 0) + 1);
    }

    return nodes.map((node) => {
      const moduleIdx = moduleIndexMap.get(node.module) ?? 0;
      const baseTheta = (moduleIdx / Math.max(1, modules.length)) * Math.PI * 2;
      const nodeRand = mulberry32((repoId ?? 1) ^ hashString(node.id));
      const jitterTheta = (nodeRand() - 0.5) * 0.85;
      const phi = 0.22 + nodeRand() * 1.05;
      const radiusScale = 0.45 + rand() * 0.48;
      const size = Math.max(
        2.6,
        Math.min(8.5, 2.2 + Math.sqrt(Math.max(1, node.line_count)) * 0.28)
      );
      return {
        node,
        theta: baseTheta + jitterTheta,
        phi,
        radiusScale,
        size,
        color: LANG_COLORS[node.language] ?? "#8FB4FF",
        moduleIdx,
        moduleCount: Math.max(1, modules.length),
        depth: Math.max(1, node.id.split("/").length),
        degree: degMap.get(node.id) ?? 0,
        randVal: nodeRand(),
      };
    });
  }, [nodes, edges, repoId]);

  useEffect(() => {
    angleRef.current = 0;
    panRef.current = { x: 0, y: 0 };
  }, [resetNonce, repoId]);

  useEffect(() => {
    if (prevModeRef.current !== artMode) {
      const snap = new Map<string, { x: number; y: number }>();
      for (const p of projectedRef.current) {
        snap.set(p.id, { x: p.x, y: p.y });
      }
      prevPositionsRef.current = snap;
      morphStartRef.current = performance.now();
      prevModeRef.current = artMode;
    }
  }, [artMode]);

  useEffect(() => {
    if (prevRepoRef.current !== repoId) {
      switchStartRef.current = performance.now();
      introStartRef.current = performance.now();
      prevRepoRef.current = repoId;
    }
  }, [repoId]);

  useEffect(() => {
    rippleRef.current = 0;
  }, [selectedFile]);

  useEffect(() => {
    if (!tourFocusFile) return;
    const target = seeds.find((d) => d.node.id === tourFocusFile);
    if (target) {
      angleRef.current = -target.theta + Math.PI / 2;
    }
  }, [tourFocusFile, seeds]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let isHidden = typeof document !== "undefined" ? document.hidden : false;
    const onVis = () => {
      isHidden = document.hidden;
    };
    document.addEventListener("visibilitychange", onVis);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    const render = (now: number) => {
      const rect = container.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      ctx.clearRect(0, 0, w, h);

      if (!isHidden && !prefersReducedMotion && !tourFocusFile) {
        angleRef.current += 0.0022;
      }
      if (!isHidden && !prefersReducedMotion && selectedFile) {
        rippleRef.current = (rippleRef.current + 0.014) % 1;
      }

      const morphElapsed = now - morphStartRef.current;
      const morphT =
        prefersReducedMotion || morphStartRef.current === 0 || morphElapsed >= 900
          ? 1
          : easeInOutCubic(morphElapsed / 900);

      const switchElapsed = now - switchStartRef.current;
      const switchFactor =
        !prefersReducedMotion && switchStartRef.current > 0 && switchElapsed < 700
          ? Math.sin((switchElapsed / 700) * Math.PI)
          : 0;

      const introElapsed = now - introStartRef.current;
      const introProgress =
        !introActive || prefersReducedMotion
          ? 1
          : Math.min(1, introElapsed / 1400);

      const cx = w / 2 + panRef.current.x;
      const cy = h * (artMode === "dome" ? 0.57 : 0.5) + panRef.current.y;
      const R = Math.min(w * 0.41, h * 0.44) * zoom;

      // Mode-specific background lattice
      ctx.save();
      ctx.globalAlpha = introProgress;
      ctx.strokeStyle =
        nodes.length === 0
          ? "rgba(143, 180, 255, 0.14)"
          : "rgba(143, 180, 255, 0.22)";
      ctx.lineWidth = 1;

      if (artMode === "dome") {
        const baseGrad = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.08);
        baseGrad.addColorStop(0, "rgba(143, 180, 255, 0.12)");
        baseGrad.addColorStop(0.65, "rgba(16, 24, 48, 0.28)");
        baseGrad.addColorStop(1, "rgba(6, 8, 17, 0)");
        ctx.fillStyle = baseGrad;
        ctx.beginPath();
        ctx.ellipse(cx, cy + R * 0.06, R * 1.05, R * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.ellipse(cx, cy, R, R * 0.3, 0, 0, Math.PI * 2);
        ctx.stroke();

        for (const frac of [0.35, 0.65, 0.88]) {
          const ringY = cy - R * Math.sin(frac * (Math.PI / 2)) * 0.85;
          const ringR = R * Math.cos(frac * (Math.PI / 2));
          ctx.beginPath();
          ctx.ellipse(cx, ringY, ringR, ringR * 0.28, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI + angleRef.current * 0.5;
          ctx.beginPath();
          for (let step = 0; step <= 24; step += 1) {
            const t = (step / 24) * Math.PI;
            const px = cx + R * Math.cos(t) * Math.cos(a);
            const py =
              cy - R * Math.sin(t) * 0.86 + R * Math.cos(t) * Math.sin(a) * 0.28;
            if (step === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      } else if (artMode === "rings") {
        for (const ringFrac of [0.28, 0.52, 0.76, 1.0]) {
          ctx.beginPath();
          ctx.arc(cx, cy, R * ringFrac, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (artMode === "galaxy") {
        const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, R * 0.9);
        coreGrad.addColorStop(0, "rgba(208, 138, 85, 0.22)");
        coreGrad.addColorStop(0.5, "rgba(143, 180, 255, 0.08)");
        coreGrad.addColorStop(1, "rgba(6, 8, 17, 0)");
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 0.95, 0, Math.PI * 2);
        ctx.fill();
      } else if (artMode === "city") {
        // Isometric district grid
        ctx.strokeStyle = "rgba(143, 180, 255, 0.12)";
        for (let g = -4; g <= 4; g += 1) {
          ctx.beginPath();
          ctx.moveTo(cx + g * 28 - 110, cy + g * 14 + 55);
          ctx.lineTo(cx + g * 28 + 110, cy + g * 14 - 55);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx + g * 28 - 110, cy - g * 14 - 55);
          ctx.lineTo(cx + g * 28 + 110, cy - g * 14 + 55);
          ctx.stroke();
        }
      }
      ctx.restore();

      const maxDegree = Math.max(1, ...seeds.map((s) => s.degree));
      const maxDepth = Math.max(1, ...seeds.map((s) => s.depth));

      const projected: ProjectedNode[] = seeds.map((dn, idx) => {
        let tx = cx;
        let ty = cy;
        let tz = 0;

        if (artMode === "dome") {
          const rotTheta = dn.theta + angleRef.current;
          const r = R * dn.radiusScale;
          const x3d = r * Math.cos(dn.phi) * Math.cos(rotTheta);
          const z3d = r * Math.cos(dn.phi) * Math.sin(rotTheta);
          const y3d = r * Math.sin(dn.phi) * 0.85;
          tx = cx + x3d;
          ty = cy - y3d + z3d * 0.26;
          tz = z3d;
        } else if (artMode === "galaxy") {
          const armAngle =
            (dn.moduleIdx / dn.moduleCount) * Math.PI * 2 + angleRef.current * 0.6;
          const centrality = 1 - dn.degree / maxDegree;
          const dist = R * (0.16 + centrality * 0.72 + dn.randVal * 0.14);
          const spiral = armAngle + dist * 0.012 + (dn.randVal - 0.5) * 0.45;
          tx = cx + Math.cos(spiral) * dist;
          ty = cy + Math.sin(spiral) * dist * 0.72;
          tz = Math.sin(spiral) * dist * 0.3;
        } else if (artMode === "city") {
          const cols = Math.max(4, Math.ceil(Math.sqrt(seeds.length)));
          const gx = (idx % cols) - cols / 2;
          const gy = Math.floor(idx / cols) - cols / 2;
          const isoX = (gx - gy) * 24 * zoom;
          const isoY = (gx + gy) * 12 * zoom;
          tx = cx + isoX;
          ty = cy + isoY;
          tz = gx + gy;
        } else {
          // rings by folder depth
          const ringFrac = 0.24 + ((dn.depth - 1) / Math.max(1, maxDepth)) * 0.72;
          const a = dn.theta + angleRef.current * 0.4;
          tx = cx + Math.cos(a) * R * ringFrac;
          ty = cy + Math.sin(a) * R * ringFrac;
          tz = 0;
        }

        // Particle switch scatter
        if (switchFactor > 0) {
          tx += Math.cos(dn.theta * 3) * 48 * switchFactor;
          ty += Math.sin(dn.phi * 5) * 48 * switchFactor;
        }

        // Morph from previous mode position
        let x = tx;
        let y = ty;
        if (morphT < 1) {
          const prev = prevPositionsRef.current.get(dn.node.id);
          if (prev) {
            x = prev.x + (tx - prev.x) * morphT;
            y = prev.y + (ty - prev.y) * morphT;
          }
        }

        // Intro fly-in
        if (introProgress < 1) {
          x = cx + (x - cx) * introProgress;
          y = cy + (y - cy) * introProgress;
        }

        const towerH = Math.max(
          8,
          Math.min(48, 8 + Math.sqrt(Math.max(1, dn.node.line_count)) * 1.9)
        );
        return {
          id: dn.node.id,
          x,
          y,
          z: tz,
          r: dn.size * (0.9 + (tz / Math.max(1, R)) * 0.18),
          towerH,
          windows: Math.min(6, Math.max(1, dn.node.symbol_count)),
          node: dn.node,
          color: dn.color,
        };
      });

      // Gentle camera glide toward selected file
      if (selectedFile && !prefersReducedMotion) {
        const target = projected.find((p) => p.id === selectedFile);
        if (target) {
          const targetPanX = (w / 2 - target.x) * 0.12;
          const targetPanY = (h / 2 - target.y) * 0.12;
          panRef.current.x += (targetPanX - panRef.current.x) * 0.08;
          panRef.current.y += (targetPanY - panRef.current.y) * 0.08;
        }
      } else {
        panRef.current.x *= 0.9;
        panRef.current.y *= 0.9;
      }

      projected.sort((a, b) => a.z - b.z);
      projectedRef.current = projected;
      const byId = new Map(projected.map((p) => [p.id, p]));

      // Import edges
      if (showEdges && edges.length > 0 && introProgress > 0.5) {
        for (const edge of edges) {
          const src = byId.get(edge.source);
          const dst = byId.get(edge.target);
          if (!src || !dst) continue;
          const isBlastEdge =
            blastRadius &&
            (src.id === selectedFile ||
              dst.id === selectedFile ||
              (blastRadius.hopByFile[src.id] &&
                (blastRadius.hopByFile[dst.id] || dst.id === selectedFile)));

          ctx.beginPath();
          const midX = artMode === "rings" ? cx : (src.x + dst.x) / 2;
          const midY =
            artMode === "rings" ? cy : Math.min(src.y, dst.y) - 18;
          ctx.moveTo(src.x, src.y);
          ctx.quadraticCurveTo(midX, midY, dst.x, dst.y);
          ctx.strokeStyle = isBlastEdge
            ? "rgba(208, 138, 85, 0.72)"
            : blastRadius
            ? "rgba(143, 180, 255, 0.06)"
            : edge.relationship === "direct"
            ? "rgba(143, 180, 255, 0.24)"
            : "rgba(208, 138, 85, 0.18)";
          ctx.lineWidth = isBlastEdge ? 1.5 : 0.8;
          ctx.stroke();
        }
      }

      // Ripple rings
      if (selectedFile) {
        const sel = byId.get(selectedFile);
        if (sel) {
          for (let ring = 0; ring < 3; ring += 1) {
            const phase = (rippleRef.current + ring * 0.33) % 1;
            const ringRadius = 10 + phase * 64;
            ctx.beginPath();
            ctx.arc(sel.x, sel.y, ringRadius, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(208, 138, 85, ${(1 - phase) * 0.65})`;
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        }
      }

      // Draw nodes (or City towers)
      for (const p of projected) {
        const isSelected = p.id === selectedFile || p.id === tourFocusFile;
        const hop = blastRadius?.hopByFile[p.id];
        let alpha = 0.92;
        let fill = p.color;

        if (blastRadius) {
          if (p.id === selectedFile) {
            fill = "#D08A55";
            alpha = 1;
          } else if (hop === 1) {
            fill = "#D08A55";
            alpha = 0.95;
          } else if (hop === 2) {
            fill = "#D08A55";
            alpha = 0.68;
          } else if (hop === 3) {
            fill = "#D08A55";
            alpha = 0.45;
          } else {
            alpha = 0.18;
          }
        }

        ctx.save();
        ctx.globalAlpha = alpha * introProgress;

        if (artMode === "city") {
          const wTower = 10;
          ctx.fillStyle = "rgba(14, 19, 34, 0.88)";
          ctx.strokeStyle = isSelected ? "#FFFFFF" : fill;
          ctx.lineWidth = isSelected ? 1.5 : 1;
          ctx.fillRect(p.x - wTower / 2, p.y - p.towerH, wTower, p.towerH);
          ctx.strokeRect(p.x - wTower / 2, p.y - p.towerH, wTower, p.towerH);
          // Lit windows from symbol_count
          ctx.fillStyle = fill;
          for (let win = 0; win < p.windows; win += 1) {
            const wy = p.y - 5 - win * 6;
            if (wy > p.y - p.towerH + 2) {
              ctx.fillRect(p.x - 2.5, wy, 5, 2.5);
            }
          }
        } else {
          ctx.fillStyle = fill;
          ctx.shadowColor = fill;
          ctx.shadowBlur = isSelected ? 16 : 8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, isSelected ? p.r * 1.45 : p.r, 0, Math.PI * 2);
          ctx.fill();
          if (isSelected) {
            ctx.strokeStyle = "#FFFFFF";
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVis);
      observer.disconnect();
    };
  }, [
    seeds,
    edges,
    nodes.length,
    artMode,
    zoom,
    showEdges,
    selectedFile,
    blastRadius,
    tourFocusFile,
    introActive,
  ]);

  const findHitNode = (clientX: number, clientY: number): ProjectedNode | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const list = projectedRef.current;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      if (artMode === "city") {
        if (
          x >= p.x - 8 &&
          x <= p.x + 8 &&
          y >= p.y - p.towerH - 4 &&
          y <= p.y + 4
        ) {
          return p;
        }
      } else {
        const dx = x - p.x;
        const dy = y - p.y;
        if (dx * dx + dy * dy <= (p.r + 6) * (p.r + 6)) {
          return p;
        }
      }
    }
    return null;
  };

  return (
    <div ref={containerRef} className="relative h-full w-full select-none">
      <canvas
        ref={canvasRef}
        aria-label="Repository spatial art canvas"
        onMouseMove={(e) => {
          const hit = findHitNode(e.clientX, e.clientY);
          if (hit) {
            setHovered({ x: hit.x, y: hit.y, node: hit.node });
          } else if (hovered) {
            setHovered(null);
          }
        }}
        onMouseLeave={() => setHovered(null)}
        onClick={(e) => {
          const hit = findHitNode(e.clientX, e.clientY);
          onSelectFile(hit ? hit.id : null);
        }}
        className="h-full w-full cursor-pointer"
      />

      {hovered && (
        <div
          className="pointer-events-none absolute z-20 rounded-md px-2.5 py-1 text-[11px] atlas-glass"
          style={{
            left: Math.max(8, hovered.x + 12),
            top: Math.max(8, hovered.y - 28),
          }}
        >
          <p className="font-medium text-[var(--atlas-text-primary)]">
            {hovered.node.id}
          </p>
          <p className="text-[10px] text-[var(--atlas-ice)]">
            {hovered.node.language} · {hovered.node.line_count} lines
          </p>
        </div>
      )}
    </div>
  );
});
