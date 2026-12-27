"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Copy,
  FileCode2,
  Folder,
  GitBranch,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import {
  fetchFileContent,
  fetchRepository,
  fetchRepositoryTree,
} from "@/lib/api";
import { cn } from "@/lib/utils";

function RepositoryFilesContent() {
  const searchParams = useSearchParams();
  const repoId = searchParams.get("id") || "";
  const initialPath = searchParams.get("path");
  const [selectedPath, setSelectedPath] = useState<string | null>(initialPath);
  const [filterQuery, setFilterQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const { data: repo } = useQuery({
    queryKey: ["repository", repoId],
    queryFn: () => fetchRepository(repoId),
    enabled: Boolean(repoId),
  });

  const { data: tree, isLoading: treeLoading } = useQuery({
    queryKey: ["repository-tree", repoId, repo?.selected_branch],
    queryFn: () => fetchRepositoryTree(repoId, repo?.selected_branch),
    enabled: Boolean(repo),
  });

  const { data: fileData, isLoading: fileLoading } = useQuery({
    queryKey: ["repository-file", repoId, selectedPath, repo?.selected_branch],
    queryFn: () =>
      fetchFileContent(repoId, selectedPath as string, repo?.selected_branch),
    enabled: Boolean(repo && selectedPath),
  });

  const filteredEntries = useMemo(() => {
    const entries = tree?.entries || [];
    const blobs = entries.filter((e) => e.type === "blob");
    if (!filterQuery.trim()) return blobs.slice(0, 300);
    const q = filterQuery.toLowerCase();
    return blobs.filter((e) => e.path.toLowerCase().includes(q)).slice(0, 300);
  }, [tree, filterQuery]);

  const handleCopy = async () => {
    if (!fileData?.content) return;
    await navigator.clipboard.writeText(fileData.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <AppShell breadcrumb={repo ? `${repo.full_name} · Explorer` : "Explorer"}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={`/repositories/detail?id=${repoId}`}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Overview
            </Link>
            {repo && (
              <span className="inline-flex items-center gap-1.5 rounded border border-[#262830] bg-[#16181d] px-2 py-0.5 text-[11px] font-mono text-zinc-300">
                <GitBranch className="h-3 w-3 text-blue-400" />
                {repo.selected_branch}
              </span>
            )}
          </div>
          {tree && (
            <span className="text-[11px] font-mono text-zinc-500">
              {tree.entries.filter((e) => e.type === "blob").length} files
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4 rounded-lg border border-[#262830] bg-[#16181d] flex flex-col h-[72vh]">
            <div className="border-b border-[#262830] p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Filter files by path..."
                  className="h-8 w-full rounded-md border border-[#262830] bg-[#111216] pl-8 pr-3 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-blue-500/50 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {treeLoading ? (
                <p className="p-4 text-xs text-zinc-400">Loading file tree...</p>
              ) : filteredEntries.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  <Folder className="mx-auto h-5 w-5 text-zinc-600 mb-2" />
                  No matching files found.
                </div>
              ) : (
                filteredEntries.map((entry) => (
                  <button
                    key={entry.path}
                    type="button"
                    onClick={() => setSelectedPath(entry.path)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs transition-colors",
                      selectedPath === entry.path
                        ? "bg-blue-500/15 text-blue-400"
                        : "text-zinc-300 hover:bg-zinc-800/60"
                    )}
                  >
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    <span className="truncate font-mono text-[11px]">
                      {entry.path}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-8 rounded-lg border border-[#262830] bg-[#16181d] flex flex-col h-[72vh]">
            <div className="flex items-center justify-between border-b border-[#262830] px-4 py-2.5">
              <span className="truncate font-mono text-xs text-zinc-200">
                {selectedPath || "Select a file to view source code"}
              </span>
              {fileData && (
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-[11px] text-zinc-500">
                    {fileData.size} bytes
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 rounded border border-[#262830] bg-[#111216] px-2 py-1 text-[11px] text-zinc-300 hover:text-zinc-100"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-auto bg-[#0d0e12] p-4 font-mono text-xs">
              {!selectedPath ? (
                <div className="flex h-full items-center justify-center text-zinc-500">
                  Choose a file from the explorer on the left.
                </div>
              ) : fileLoading ? (
                <div className="text-zinc-400">Loading file content...</div>
              ) : fileData ? (
                <pre className="leading-relaxed text-zinc-200">
                  {fileData.content.split("\n").map((line, idx) => (
                    <div key={idx} className="flex">
                      <span className="mr-4 w-10 select-none text-right text-zinc-600">
                        {idx + 1}
                      </span>
                      <span className="whitespace-pre">{line}</span>
                    </div>
                  ))}
                </pre>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function RepositoryFilesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-zinc-400">Loading...</div>}>
      <RepositoryFilesContent />
    </Suspense>
  );
}
