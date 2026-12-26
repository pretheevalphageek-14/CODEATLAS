"use client";

import { FolderGit2 } from "lucide-react";
import type { RepositoryOut } from "@/lib/api";

export function RepoSelector({
  repos,
  selectedId,
  onChange,
}: {
  repos: RepositoryOut[];
  selectedId: number | null;
  onChange: (id: number) => void;
}) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-[#262830] bg-[#16181d] px-3 py-1.5 text-xs">
      <FolderGit2 className="h-3.5 w-3.5 text-blue-400 shrink-0" />
      <select
        aria-label="Select repository"
        value={selectedId ?? ""}
        onChange={(e) => onChange(Number(e.target.value))}
        className="bg-transparent text-xs text-zinc-200 focus:outline-none"
      >
        {repos.length === 0 ? (
          <option value="" className="bg-[#16181d]">
            No repositories connected
          </option>
        ) : (
          repos.map((r) => (
            <option key={r.id} value={r.id} className="bg-[#16181d]">
              {r.full_name}
            </option>
          ))
        )}
      </select>
    </div>
  );
}
