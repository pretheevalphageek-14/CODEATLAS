"use client";

import { AlertTriangle, X } from "lucide-react";
import { GlassPanel } from "@/components/ui/glass-panel";
import type { BlastRadiusResult } from "@/lib/blast-radius";

export function BlastRadiusPanel({
  result,
  onClose,
}: {
  result: BlastRadiusResult;
  onClose: () => void;
}) {
  return (
    <GlassPanel className="p-3.5 space-y-2.5 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--atlas-copper)]">
            Blast Radius · Estimate based on detected imports
          </p>
          <p className="mt-0.5 truncate font-medium text-[var(--atlas-text-primary)]">
            {result.targetFile}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close blast radius"
          className="rounded p-1 text-[var(--atlas-text-muted)] hover:text-[var(--atlas-text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] px-2.5 py-1.5">
          <span className="text-[10px] text-[var(--atlas-text-muted)]">
            Affected Files
          </span>
          <p className="font-display text-base text-[var(--atlas-copper)]">
            {result.affectedCount}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] px-2.5 py-1.5">
          <span className="text-[10px] text-[var(--atlas-text-muted)]">
            Of Mapped Repo
          </span>
          <p className="font-display text-base text-[var(--atlas-ice)]">
            {result.percentage}%
          </p>
        </div>
      </div>

      {/* Hop breakdown */}
      <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1">
        {([1, 2, 3] as const).map((hop) => {
          const files = result.hops[hop];
          if (files.length === 0) return null;
          return (
            <div key={hop}>
              <p className="text-[10px] uppercase tracking-wider text-[var(--atlas-text-muted)]">
                Hop {hop} ({files.length})
              </p>
              <div className="mt-0.5 space-y-0.5">
                {files.map((f) => (
                  <p
                    key={f}
                    className="truncate text-[11px] text-[var(--atlas-text-secondary)]"
                  >
                    {f}
                  </p>
                ))}
              </div>
            </div>
          );
        })}
        {result.affectedCount === 0 && (
          <p className="text-[11px] text-[var(--atlas-text-muted)]">
            No reverse importers detected within 3 hops.
          </p>
        )}
      </div>

      {/* Overlapping Risks */}
      {(result.overlappingBugs.length > 0 ||
        result.overlappingSecurity.length > 0 ||
        result.overlappingCycles.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--atlas-glass-border)] pt-2 text-[10px]">
          <AlertTriangle className="h-3 w-3 text-[var(--atlas-risk)]" />
          {result.overlappingBugs.length > 0 && (
            <span className="rounded bg-[var(--atlas-risk-soft)] px-1.5 py-0.5 text-[var(--atlas-risk)]">
              {result.overlappingBugs.length} bug(s)
            </span>
          )}
          {result.overlappingSecurity.length > 0 && (
            <span className="rounded bg-[var(--atlas-risk-soft)] px-1.5 py-0.5 text-[var(--atlas-risk)]">
              {result.overlappingSecurity.length} security
            </span>
          )}
          {result.overlappingCycles.length > 0 && (
            <span className="rounded bg-[var(--atlas-copper-soft)] px-1.5 py-0.5 text-[var(--atlas-copper)]">
              {result.overlappingCycles.length} cycle(s)
            </span>
          )}
        </div>
      )}
    </GlassPanel>
  );
}
