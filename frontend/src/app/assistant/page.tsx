"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Bot,
  FileCode2,
  MessageSquarePlus,
  Send,
  Sparkles,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { RepoSelector } from "@/components/shared/repo-selector";
import {
  askAssistant,
  createConversation,
  fetchAIStatus,
  fetchConversation,
  fetchConversations,
  fetchRepositories,
  type AssistantReasoningMode,
} from "@/lib/api";
import { cn } from "@/lib/utils";

const STARTER_QUESTIONS = [
  "Explain the overall architecture of this repository.",
  "Where is authentication or request handling implemented?",
  "Which files have the most dependencies?",
];

export default function AssistantPage() {
  const queryClient = useQueryClient();
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [question, setQuestion] = useState("");
  const [reasoningMode, setReasoningMode] =
    useState<AssistantReasoningMode>("standard");
  const [focusFile, setFocusFile] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: aiStatus } = useQuery({
    queryKey: ["ai-status"],
    queryFn: fetchAIStatus,
  });

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  useEffect(() => {
    if (selectedRepoId === null && repos.length > 0) {
      setSelectedRepoId(repos[0].id);
    }
  }, [repos, selectedRepoId]);

  const { data: conversations = [] } = useQuery({
    queryKey: ["assistant-conversations", selectedRepoId],
    queryFn: () => fetchConversations(selectedRepoId ?? undefined),
    enabled: selectedRepoId !== null,
  });

  useEffect(() => {
    if (conversations.length > 0 && activeConvId === null) {
      setActiveConvId(conversations[0].id);
    }
  }, [conversations, activeConvId]);

  const { data: activeConv } = useQuery({
    queryKey: ["assistant-conversation", activeConvId],
    queryFn: () => fetchConversation(activeConvId as number),
    enabled: activeConvId !== null,
  });

  const newConvMutation = useMutation({
    mutationFn: () =>
      createConversation(selectedRepoId as number, "Codebase Q&A"),
    onSuccess: async (conv) => {
      setActiveConvId(conv.id);
      await queryClient.invalidateQueries({
        queryKey: ["assistant-conversations", selectedRepoId],
      });
    },
  });

  const askMutation = useMutation({
    mutationFn: async (text: string) => {
      let convId = activeConvId;
      if (convId === null && selectedRepoId !== null) {
        const created = await createConversation(selectedRepoId, text.slice(0, 48));
        convId = created.id;
        setActiveConvId(created.id);
      }
      return askAssistant(convId as number, text, {
        focusFile,
        reasoningMode,
      });
    },
    onSuccess: async () => {
      setQuestion("");
      setErrorMsg(null);
      await queryClient.invalidateQueries({
        queryKey: ["assistant-conversation", activeConvId],
      });
      await queryClient.invalidateQueries({
        queryKey: ["assistant-conversations", selectedRepoId],
      });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : "Failed to get response");
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim() || selectedRepoId === null) return;
    askMutation.mutate(question.trim());
  };

  return (
    <AppShell breadcrumb="AI Assistant" denseOverlay>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-zinc-100">
              AI Codebase Assistant
            </h1>
            <p className="text-xs text-zinc-400">
              Ask repository-aware questions backed by hybrid retrieval and source-line citations.
            </p>
          </div>
          <RepoSelector
            repos={repos}
            selectedId={selectedRepoId}
            onChange={(id) => {
              setSelectedRepoId(id);
              setActiveConvId(null);
            }}
          />
        </div>

        {aiStatus && !aiStatus.openai_configured && (
          <div className="flex items-start gap-2 rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
            <span>
              <code className="font-mono">OPENAI_API_KEY</code> is not configured in{" "}
              <code className="font-mono">.env</code>. Add your key to enable LLM answers.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Conversation History Sidebar */}
          <div className="lg:col-span-3 rounded-lg border border-[#262830] bg-[#16181d] p-3 flex flex-col h-[68vh]">
            <button
              type="button"
              disabled={selectedRepoId === null || newConvMutation.isPending}
              onClick={() => newConvMutation.mutate()}
              className="flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              New Conversation
            </button>

            <div className="mt-3 flex-1 space-y-1 overflow-y-auto">
              {conversations.length === 0 ? (
                <p className="py-6 text-center text-[11px] text-zinc-500">
                  No conversations yet.
                </p>
              ) : (
                conversations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveConvId(c.id)}
                    className={cn(
                      "w-full truncate rounded px-2.5 py-2 text-left text-xs transition-colors",
                      activeConvId === c.id
                        ? "bg-blue-500/15 text-blue-400"
                        : "text-zinc-300 hover:bg-zinc-800/60"
                    )}
                  >
                    {c.title}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Chat Thread */}
          <div className="lg:col-span-9 rounded-lg border border-[#262830] bg-[#16181d] flex flex-col h-[68vh]">
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {!activeConv || activeConv.messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center px-4">
                  <Bot className="h-8 w-8 text-violet-400 mb-3" />
                  <p className="text-sm font-medium text-zinc-200">
                    Ask anything about this repository
                  </p>
                  <p className="mt-1 max-w-md text-xs text-zinc-500">
                    Responses cite exact file paths and line ranges from indexed source code.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {STARTER_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setQuestion(q)}
                        className="rounded-md border border-[#262830] bg-[#111216] px-3 py-1.5 text-[11px] text-zinc-300 hover:border-blue-500/40 transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                activeConv.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      "rounded-lg border p-3.5 text-xs",
                      m.role === "user"
                        ? "ml-auto max-w-2xl border-blue-500/25 bg-blue-500/10 text-zinc-100"
                        : "border-[#262830] bg-[#111216] text-zinc-200"
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400 mb-1.5">
                      {m.role === "assistant" ? (
                        <>
                          <Sparkles className="h-3 w-3 text-violet-400" />
                          <span>CODEATLAS Assistant</span>
                        </>
                      ) : (
                        <span>You</span>
                      )}
                    </div>
                    <div className="whitespace-pre-wrap leading-relaxed">
                      {m.content}
                    </div>

                    {m.citations.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#262830] pt-2.5">
                        {m.citations.map((cit, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded border border-[#262830] bg-[#16181d] px-2 py-0.5 font-mono text-[10px] text-blue-400"
                          >
                            <FileCode2 className="h-2.5 w-2.5" />
                            {cit.file_path}:{cit.start_line}-{cit.end_line}
                          </span>
                        ))}
                      </div>
                    )}

                    {m.follow_ups.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {m.follow_ups.map((fu, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setQuestion(fu)}
                            className="rounded border border-[#262830] bg-[#16181d] px-2 py-1 text-[10px] text-zinc-400 hover:text-zinc-200"
                          >
                            {fu}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {errorMsg && (
              <div className="mx-4 mb-2 rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {errorMsg}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="space-y-2 border-t border-[#262830] p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Reasoning mode"
                  value={reasoningMode}
                  onChange={(e) =>
                    setReasoningMode(e.target.value as AssistantReasoningMode)
                  }
                  className="h-8 rounded-md border border-[#262830] bg-[#111216] px-2.5 text-[11px] text-zinc-200 focus:border-blue-500/50 focus:outline-none"
                >
                  <option value="standard">Mode: Standard RAG + KG</option>
                  <option value="architecture">Mode: Architecture</option>
                  <option value="debugging">Mode: Debugging</option>
                </select>
                <input
                  type="text"
                  value={focusFile}
                  onChange={(e) => setFocusFile(e.target.value)}
                  placeholder="Optional focus file (e.g. app/api/auth.py)"
                  className="h-8 flex-1 min-w-[200px] rounded-md border border-[#262830] bg-[#111216] px-2.5 font-mono text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:border-blue-500/50 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  disabled={selectedRepoId === null || askMutation.isPending}
                  placeholder={
                    selectedRepoId === null
                      ? "Connect a repository first..."
                      : "Ask about functions, auth flows, or dependencies..."
                  }
                  className="h-9 flex-1 rounded-md border border-[#262830] bg-[#111216] px-3 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-blue-500/50 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={
                    selectedRepoId === null ||
                    !question.trim() ||
                    askMutation.isPending
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {askMutation.isPending ? "Thinking..." : "Ask"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
