"use client";

import { ChevronLeft, ChevronRight, Compass, X } from "lucide-react";
import { GlassPanel } from "@/components/ui/glass-panel";
import type { TourStop } from "@/lib/blast-radius";

export function GuidedTourCard({
  stops,
  index,
  onPrev,
  onNext,
  onExit,
}: {
  stops: TourStop[];
  index: number;
  onPrev: () => void;
  onNext: () => void;
  onExit: () => void;
}) {
  const stop = stops[index];
  if (!stop) return null;

  return (
    <GlassPanel className="p-3.5 space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-[var(--atlas-ice)]">
          <Compass className="h-3.5 w-3.5" />
          <span>
            Guided Tour · {index + 1} / {stops.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onExit}
          aria-label="Exit tour"
          className="rounded p-1 text-[var(--atlas-text-muted)] hover:text-[var(--atlas-text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div>
        <p className="truncate font-medium text-[var(--atlas-text-primary)]">
          {stop.filePath}
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--atlas-text-muted)]">
          {stop.symbolCount} AST symbols · {stop.importers.length} direct importer(s)
        </p>
      </div>

      {stop.importers.length > 0 && (
        <div className="max-h-16 overflow-y-auto rounded border border-[var(--atlas-glass-border)] bg-[var(--atlas-glass-elevated)] p-2 text-[10px] text-[var(--atlas-text-secondary)]">
          Imported by: {stop.importers.slice(0, 4).join(", ")}
          {stop.importers.length > 4 ? ` +${stop.importers.length - 4} more` : ""}
        </div>
      )}

      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={onPrev}
          disabled={index === 0}
          className="inline-flex items-center gap-1 rounded border border-[var(--atlas-glass-border)] px-2.5 py-1 text-[11px] text-[var(--atlas-text-secondary)] hover:text-[var(--atlas-text-primary)] disabled:opacity-40"
        >
          <ChevronLeft className="h-3 w-3" />
          Back
        </button>
        <button
          type="button"
          onClick={index === stops.length - 1 ? onExit : onNext}
          className="inline-flex items-center gap-1 rounded bg-[var(--atlas-ice-soft)] border border-[var(--atlas-ice)]/40 px-2.5 py-1 text-[11px] text-[var(--atlas-ice)] hover:bg-[var(--atlas-ice)]/20"
        >
          {index === stops.length - 1 ? "Finish" : "Next"}
          <ChevronRight className="h-3 w-3" />
        </button>
      </div>
    </GlassPanel>
  );
}
