"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ArchitectureExplorer } from "@/components/architecture/architecture-explorer";

function RepoArchitectureContent() {
  const searchParams = useSearchParams();
  const id = Number(searchParams.get("id") || 0);
  return <ArchitectureExplorer initialRepoId={id || undefined} />;
}

export default function RepoArchitecturePage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-zinc-400">Loading...</div>}>
      <RepoArchitectureContent />
    </Suspense>
  );
}
