"use client";

import { useParams } from "next/navigation";
import { ArchitectureExplorer } from "@/components/architecture/architecture-explorer";

export default function RepoArchitecturePage() {
  const params = useParams<{ id: string }>();
  return <ArchitectureExplorer initialRepoId={Number(params.id)} />;
}
