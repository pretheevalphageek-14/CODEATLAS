"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Download, FileText, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { RepoSelector } from "@/components/shared/repo-selector";
import {
  fetchDocumentation,
  fetchRepositories,
  generateDocumentation,
} from "@/lib/api";
import { saveMarkdownFile, sendDesktopNotification } from "@/lib/desktop";

const DOC_TYPES = [
  { value: "readme", label: "README" },
  { value: "architecture", label: "Architecture Guide" },
  { value: "api", label: "API & Symbols" },
  { value: "module", label: "Module Overview" },
  { value: "onboarding", label: "Onboarding Guide" },
];

export default function DocumentationPage() {
  const queryClient = useQueryClient();
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [docType, setDocType] = useState("readme");
  const [draftMarkdown, setDraftMarkdown] = useState("");
  const [copied, setCopied] = useState(false);

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  useEffect(() => {
    if (selectedRepoId === null && repos.length > 0) {
      setSelectedRepoId(repos[0].id);
    }
  }, [repos, selectedRepoId]);

  const { data: docs = [] } = useQuery({
    queryKey: ["repository-docs", selectedRepoId],
    queryFn: () => fetchDocumentation(selectedRepoId as number),
    enabled: selectedRepoId !== null,
  });

  useEffect(() => {
    if (docs.length > 0 && !draftMarkdown) {
      setDraftMarkdown(docs[0].content_markdown);
    }
  }, [docs, draftMarkdown]);

  const generateMutation = useMutation({
    mutationFn: () => generateDocumentation(selectedRepoId as number, docType),
    onSuccess: async (doc) => {
      setDraftMarkdown(doc.content_markdown);
      await queryClient.invalidateQueries({
        queryKey: ["repository-docs", selectedRepoId],
      });
    },
  });

  const handleExport = async () => {
    if (!draftMarkdown) return;
    const saved = await saveMarkdownFile(`${docType}.md`, draftMarkdown);
    if (saved) {
      await sendDesktopNotification(
        "Documentation Exported",
        `Saved ${docType}.md successfully.`
      );
    }
  };

  const handleCopy = async () => {
    if (!draftMarkdown) return;
    await navigator.clipboard.writeText(draftMarkdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <AppShell breadcrumb="Documentation" denseOverlay>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-zinc-100">
              Documentation Generator
            </h1>
            <p className="text-xs text-zinc-400">
              Generate, edit, and export Markdown documentation from indexed symbols and dependencies.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <RepoSelector
              repos={repos}
              selectedId={selectedRepoId}
              onChange={(id) => {
                setSelectedRepoId(id);
                setDraftMarkdown("");
              }}
            />
            <select
              aria-label="Document type"
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="h-8 rounded-md border border-[#262830] bg-[#16181d] px-2.5 text-xs text-zinc-200 focus:outline-none"
            >
              {DOC_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={selectedRepoId === null || generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {generateMutation.isPending ? "Generating..." : "Generate"}
            </button>
            <button
              type="button"
              disabled={!draftMarkdown}
              onClick={handleCopy}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#262830] bg-[#16181d] px-3 text-xs font-medium text-zinc-200 hover:border-zinc-700 disabled:opacity-50"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
            <button
              type="button"
              disabled={!draftMarkdown}
              onClick={handleExport}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#262830] bg-[#16181d] px-3 text-xs font-medium text-zinc-200 hover:border-zinc-700 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export .md
            </button>
          </div>
        </div>

        {docs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] uppercase text-zinc-400">Saved Artifacts:</span>
            {docs.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setDocType(d.doc_type);
                  setDraftMarkdown(d.content_markdown);
                }}
                className="rounded border border-[#262830] bg-[#16181d] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-blue-500/40"
              >
                {d.title}
              </button>
            ))}
          </div>
        )}

        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
          {!draftMarkdown ? (
            <div className="py-16 text-center">
              <FileText className="mx-auto h-7 w-7 text-zinc-600 mb-2" />
              <p className="text-xs font-medium text-zinc-300">
                No documentation generated yet
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Select a document type and click &ldquo;Generate&rdquo; to preview and edit Markdown.
              </p>
            </div>
          ) : (
            <textarea
              value={draftMarkdown}
              onChange={(e) => setDraftMarkdown(e.target.value)}
              rows={20}
              className="w-full rounded-md border border-[#262830] bg-[#0d0e12] p-4 font-mono text-xs text-zinc-200 focus:border-blue-500/50 focus:outline-none"
            />
          )}
        </div>
      </div>
    </AppShell>
  );
}
