"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ArchitectureEdge, ArchitectureNode } from "@/lib/api";
import type { BlastRadiusResult } from "@/lib/blast-radius";

interface DomeNode3D {
  node: ArchitectureNode;
  theta: number; // azimuth
  phi: number; // elevation inside dome
  radiusScale: number;
  size: number;
  color: string;
}

interface ProjectedNode {
  id: string;
  x: number;
  y: number;
  z: number;
  r: number;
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

export function RepoDomeCanvas({
  repoId,
  nodes,
  edges,
  zoom,
  showEdges,
  resetNonce,
  selectedFile,
  blastRadius,
  tourFocusFile,
  onSelectFile,
}: {
  repoId: number | null;
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
  zoom: number;
  showEdges: boolean;
  resetNonce: number;
  selectedFile: string | null;
  blastRadius: BlastRadiusResult | null;
  tourFocusFile: string | null;
  onSelectFile: (filePath: string | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const projectedRef = useRef<ProjectedNode[]>([]);
  const angleRef = useRef(0);
  const rippleRef = useRef(0);
  const [hovered, setHovered] = useState<{
    x: number;
    y: number;
    node: ArchitectureNode;
  } | null>(null);

  const domeNodes = useMemo<DomeNode3D[]>(() => {
    if (nodes.length === 0) return [];
    const rand = mulberry32((repoId ?? 1) * 9973 + 17);
    const modules = Array.from(new Set(nodes.map((n) => n.module))).sort();
    const moduleAngle = new Map<string, number>();
    modules.forEach((m, idx) => {
      moduleAngle.set(m, (idx / Math.max(1, modules.length)) * Math.PI * 2);
    });

    return nodes.map((node) => {
      const baseTheta = moduleAngle.get(node.module) ?? 0;
      const nodeRand = mulberry32((repoId ?? 1) ^ hashString(node.id));
      const jitterTheta = (nodeRand() - 0.5) * 0.85;
      const phi = 0.22 + nodeRand() * 1.05; // 0..pi/2 inside hemisphere
      const radiusScale = 0.45 + rand() * 0.48;
      const size = Math.max(2.6, Math.min(8.5, 2.2 + Math.sqrt(Math.max(1, node.line_count)) * 0.28));
      const color = LANG_COLORS[node.language] ?? "#8FB4FF";
      return {
        node,
        theta: baseTheta + jitterTheta,
        phi,
        radiusScale,
        size,
        color,
      };
    });
  }, [nodes, repoId]);

  useEffect(() => {
    angleRef.current = 0;
  }, [resetNonce, repoId]);

  useEffect(() => {
    rippleRef.current = 0;
  }, [selectedFile]);

  // Smoothly orient dome toward tourFocusFile when Guided Tour is active
  useEffect(() => {
    if (!tourFocusFile) return;
    const target = domeNodes.find((d) => d.node.id === tourFocusFile);
    if (target) {
      angleRef.current = -target.theta + Math.PI / 2;
    }
  }, [tourFocusFile, domeNodes]);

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

    const handleVisibility = () => {
      isHidden = document.hidden;
    };
    document.addEventListener("visibilitychange", handleVisibility);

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

    const render = () => {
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

      const cx = w / 2;
      const cy = h * 0.57;
      const R = Math.min(w * 0.42, h * 0.46) * zoom;

      // Ambient dome base glow
      const baseGrad = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.08);
      baseGrad.addColorStop(0, "rgba(143, 180, 255, 0.12)");
      baseGrad.addColorStop(0.65, "rgba(16, 24, 48, 0.28)");
      baseGrad.addColorStop(1, "rgba(6, 8, 17, 0)");
      ctx.fillStyle = baseGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy + R * 0.06, R * 1.05, R * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Geodesic glass dome wireframe arcs
      ctx.strokeStyle =
        nodes.length === 0
          ? "rgba(143, 180, 255, 0.14)"
          : "rgba(143, 180, 255, 0.22)";
      ctx.lineWidth = 1;

      // Base ellipse
      ctx.beginPath();
      ctx.ellipse(cx, cy, R, R * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Latitude rings
      for (const frac of [0.35, 0.65, 0.88]) {
        const ringY = cy - R * Math.sin(frac * (Math.PI / 2)) * 0.85;
        const ringR = R * Math.cos(frac * (Math.PI / 2));
        ctx.beginPath();
        ctx.ellipse(cx, ringY, ringR, ringR * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Longitude ribs
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI + angleRef.current * 0.5;
        ctx.beginPath();
        for (let step = 0; step <= 24; step += 1) {
          const t = (step / 24) * Math.PI;
          const px = cx + R * Math.cos(t) * Math.cos(a);
          const py = cy - R * Math.sin(t) * 0.86 + R * Math.cos(t) * Math.sin(a) * 0.28;
          if (step === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Project 3D dome nodes
      const projected: ProjectedNode[] = domeNodes.map((dn) => {
        const rotTheta = dn.theta + angleRef.current;
        const r = R * dn.radiusScale;
        const x3d = r * Math.cos(dn.phi) * Math.cos(rotTheta);
        const z3d = r * Math.cos(dn.phi) * Math.sin(rotTheta);
        const y3d = r * Math.sin(dn.phi) * 0.85;
        return {
          id: dn.node.id,
          x: cx + x3d,
          y: cy - y3d + z3d * 0.26,
          z: z3d,
          r: dn.size * (0.88 + (z3d / Math.max(1, R)) * 0.22),
          node: dn.node,
          color: dn.color,
        };
      });

      projected.sort((a, b) => a.z - b.z);
      projectedRef.current = projected;
      const byId = new Map(projected.map((p) => [p.id, p]));

      // Draw import edges as subtle curved arcs
      if (showEdges && edges.length > 0) {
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
          const midX = (src.x + dst.x) / 2;
          const midY = Math.min(src.y, dst.y) - 18;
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

      // Draw ripple rings around selected file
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

      // Draw file lights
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
        ctx.globalAlpha = alpha;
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
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", handleVisibility);
      observer.disconnect();
    };
  }, [
    domeNodes,
    edges,
    nodes.length,
    zoom,
    showEdges,
    selectedFile,
    blastRadius,
    tourFocusFile,
  ]);

  const findHitNode = (clientX: number, clientY: number): ProjectedNode | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    // Search front-most nodes first
    const list = projectedRef.current;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      const dx = x - p.x;
      const dy = y - p.y;
      if (dx * dx + dy * dy <= (p.r + 6) * (p.r + 6)) {
        return p;
      }
    }
    return null;
  };

  return (
    <div ref={containerRef} className="relative h-full w-full select-none">
      <canvas
        ref={canvasRef}
        aria-label="Repository architecture glass dome"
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
}
