import Link from "next/link";
import { ArrowRight, Compass, Cpu, GitBranch, ShieldCheck } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      <header className="border-b border-[#262830] bg-[#0f1014]/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-blue-500/30 bg-blue-500/15 text-blue-400">
              <Compass className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight">CODEATLAS</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-xs font-medium text-zinc-400 hover:text-zinc-100 transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors"
            >
              Open Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <span className="inline-flex items-center rounded border border-blue-500/25 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-mono text-blue-400">
              Phase 01 — Foundation
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-zinc-100 sm:text-4xl">
              Navigate. Understand. Debug. Build.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-zinc-400">
              CODEATLAS is an AI-powered codebase intelligence platform for exploring
              repository architecture, reasoning across files with source citations,
              reviewing pull requests, and detecting security risks.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors"
              >
                Launch Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/repositories"
                className="inline-flex items-center gap-2 rounded-md border border-[#262830] bg-[#16181d] px-4 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 transition-colors"
              >
                View Repositories
              </Link>
            </div>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
              <GitBranch className="h-4 w-4 text-blue-400" />
              <h2 className="mt-3 text-sm font-medium text-zinc-100">
                Repository Intelligence
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                AST-parsed dependency graphs, semantic chunking, and cross-file navigation.
              </p>
            </div>
            <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
              <Cpu className="h-4 w-4 text-violet-400" />
              <h2 className="mt-3 text-sm font-medium text-zinc-100">
                Grounded AI Reasoning
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Hybrid vector + keyword retrieval backed by verified file and line citations.
              </p>
            </div>
            <div className="rounded-lg border border-[#262830] bg-[#16181d] p-4">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <h2 className="mt-3 text-sm font-medium text-zinc-100">
                Security &amp; PR Review
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Static analysis, secret detection, and regression-aware pull request reviews.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
