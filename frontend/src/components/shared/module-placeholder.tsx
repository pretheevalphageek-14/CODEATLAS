"use client";

import Link from "next/link";
import { ArrowLeft, Layers } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";

export function ModulePlaceholder({
  title,
  phase,
  description,
}: {
  title: string;
  phase: string;
  description: string;
}) {
  return (
    <AppShell breadcrumb={title}>
      <div className="mx-auto max-w-2xl py-12">
        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-blue-500/25 bg-blue-500/10 text-blue-400">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-blue-400">
                {phase}
              </span>
              <h1 className="text-base font-semibold text-zinc-100">{title}</h1>
            </div>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-zinc-400">
            {description}
          </p>

          <div className="mt-6 flex items-center justify-between border-t border-[#262830] pt-4">
            <span className="text-[11px] font-mono text-zinc-500">
              Status: Scheduled for implementation
            </span>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#262830] bg-[#111216] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-700 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Overview
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
