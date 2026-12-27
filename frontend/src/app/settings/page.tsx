"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Settings as SettingsIcon, XCircle } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { fetchAIStatus, fetchAuthStatus } from "@/lib/api";

export default function SettingsPage() {
  const { data: auth } = useQuery({
    queryKey: ["auth-status"],
    queryFn: fetchAuthStatus,
  });

  const { data: ai } = useQuery({
    queryKey: ["ai-status"],
    queryFn: fetchAIStatus,
  });

  return (
    <AppShell breadcrumb="Settings" denseOverlay>
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center gap-2.5">
          <SettingsIcon className="h-5 w-5 text-blue-400" />
          <div>
            <h1 className="text-lg font-semibold text-zinc-100">
              Platform Settings
            </h1>
            <p className="text-xs text-zinc-400">
              Environment configuration status for GitHub OAuth, OpenAI, and Qdrant.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-[#262830] pb-2.5">
            <span className="text-zinc-300">GitHub OAuth Integration</span>
            {auth?.github_oauth_configured ? (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Configured
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-400">
                <XCircle className="h-3.5 w-3.5" /> Missing GITHUB_CLIENT_ID / SECRET
              </span>
            )}
          </div>

          <div className="flex items-center justify-between border-b border-[#262830] pb-2.5">
            <span className="text-zinc-300">OpenAI API ({ai?.chat_model || "gpt-4o-mini"})</span>
            {ai?.openai_configured ? (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Configured
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-400">
                <XCircle className="h-3.5 w-3.5" /> Missing OPENAI_API_KEY
              </span>
            )}
          </div>

          <div className="flex items-center justify-between pb-1">
            <span className="text-zinc-300">Qdrant Vector Store ({ai?.qdrant_collection})</span>
            {ai?.qdrant_reachable ? (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Reachable
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-zinc-400">
                <XCircle className="h-3.5 w-3.5" /> Unreachable (Keyword fallback active)
              </span>
            )}
          </div>

          <div className="pt-2">
            <Link
              href="/login"
              className="inline-flex items-center rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
            >
              Manage GitHub Account
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
