"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, CheckCircle2, Compass, GitBranch, LogOut } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { fetchAuthStatus, fetchGitHubLoginUrl, logoutUser } from "@/lib/api";

export default function LoginPage() {
  const queryClient = useQueryClient();
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  const { data: auth, isLoading } = useQuery({
    queryKey: ["auth-status"],
    queryFn: fetchAuthStatus,
  });

  const handleGitHubSignIn = async () => {
    setOauthError(null);
    setRedirecting(true);
    try {
      const { authorize_url } = await fetchGitHubLoginUrl();
      window.location.href = authorize_url;
    } catch (err) {
      setRedirecting(false);
      setOauthError(
        err instanceof Error ? err.message : "Failed to initiate GitHub OAuth."
      );
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    await queryClient.invalidateQueries({ queryKey: ["auth-status"] });
    await queryClient.invalidateQueries({ queryKey: ["repositories"] });
  };

  return (
    <AppShell breadcrumb="Authentication">
      <div className="mx-auto max-w-md py-10">
        <div className="rounded-lg border border-[#262830] bg-[#16181d] p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md border border-blue-500/30 bg-blue-500/15 text-blue-400">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-zinc-100">
                Sign in to CODEATLAS
              </h1>
              <p className="text-xs text-zinc-400">
                Connect your GitHub account for private and public repositories.
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            {isLoading ? (
              <div className="rounded-md border border-[#262830] bg-[#111216] p-3 text-xs text-zinc-400">
                Checking session status...
              </div>
            ) : auth?.authenticated && auth.user ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-md border border-emerald-500/25 bg-emerald-500/10 p-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <div>
                      <p className="text-xs font-medium text-zinc-100">
                        Signed in as @{auth.user.github_login || auth.user.username}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        GitHub OAuth token encrypted &amp; stored server-side
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href="/repositories"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors"
                  >
                    Go to Repositories
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#262830] bg-[#111216] px-3 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              </div>
            ) : (
              <>
                {!auth?.github_oauth_configured && (
                  <div className="rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                      <div>
                        <p className="font-medium">GitHub OAuth not configured</p>
                        <p className="mt-1 text-[11px] text-amber-300/80">
                          Set <code className="font-mono">GITHUB_CLIENT_ID</code> and{" "}
                          <code className="font-mono">GITHUB_CLIENT_SECRET</code> in your{" "}
                          <code className="font-mono">.env</code> file to enable OAuth login. You can still connect public repositories directly.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {oauthError && (
                  <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                    {oauthError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleGitHubSignIn}
                  disabled={redirecting || !auth?.github_oauth_configured}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <GitBranch className="h-4 w-4" />
                  {redirecting ? "Redirecting to GitHub..." : "Continue with GitHub"}
                </button>

                <div className="border-t border-[#262830] pt-4 text-center">
                  <Link
                    href="/repositories"
                    className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
                  >
                    Connect a public repository without signing in
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
