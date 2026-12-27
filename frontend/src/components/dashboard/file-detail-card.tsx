"use client";

import { ExternalLink, X } from "lucide-react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { GlassPanel } from "@/components/ui/glass-panel";
import type {
  ArchitectureEdge,
  ArchitectureNode,
  BugFindingOut,
  SecurityFindingOut,
} from "@/lib/api";

export function FileDetailCard({
  repoId,
  node,
  edges,
  bugs,
  security,
  onClose,
}: {
  repoId: number;
  node: ArchitectureNode;
  edges: ArchitectureEdge[];
  bugs: BugFindingOut[];
  security: SecurityFindingOut[];
  onClose: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const imports = edges.filter((e) => e.source === node.id).map((e) => e.target);
  const importedBy = edges.filter((e) => e.target === node.id).map((e) => e.source);
  const fileBugs = bugs.filter((b) => b.file_path === node.id);
  const fileSecurity = security.filter((s) => s.file_path === node.id);

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      <GlassPanel className="p-3.5 space-y-2.5 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--atlas-ice)]">
              Selected File · {node.language}
            </p>
            <p className="mt-0.5 truncate font-medium text-[var(--atlas-text-primary)]">
              {node.id}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close file card"
            className="rounded p-1 text-[var(--atlas-text-muted)] hover:text-[var(--atlas-text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
          {[
            ["Lines", node.line_count],
            ["Symbols", node.symbol_count],
            ["Imports", imports.length],
            ["Importers", importedBy.length],
          ].map(([k, v]) => (
            <div
              key={String(k)}
              className="rounded border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] py-1"
            >
              <p className="text-[var(--atlas-text-muted)]">{k}</p>
              <p className="font-display text-xs text-[var(--atlas-text-primary)]">
                {v}
              </p>
            </div>
          ))}
        </div>

        {(fileBugs.length > 0 || fileSecurity.length > 0) && (
          <div className="flex gap-2 text-[10px]">
            {fileBugs.length > 0 && (
              <span className="rounded bg-[var(--atlas-risk-soft)] px-2 py-0.5 text-[var(--atlas-risk)]">
                {fileBugs.length} bug(s)
              </span>
            )}
            {fileSecurity.length > 0 && (
              <span className="rounded bg-[var(--atlas-risk-soft)] px-2 py-0.5 text-[var(--atlas-risk)]">
                {fileSecurity.length} security
              </span>
            )}
          </div>
        )}

        <Link
          href={`/repositories/files?id=${repoId}&path=${encodeURIComponent(node.id)}`}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--atlas-ice)]/40 bg-[var(--atlas-ice-soft)] px-3 py-1.5 text-[11px] font-medium text-[var(--atlas-ice)] hover:bg-[var(--atlas-ice)]/20"
        >
          Open in Source Explorer
          <ExternalLink className="h-3 w-3" />
        </Link>
      </GlassPanel>
    </motion.div>
  );
}
