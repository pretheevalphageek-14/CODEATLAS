"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Compass, Loader2, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchSystemHealth } from "@/lib/api";

export function StartupSplash() {
  const [dismissed, setDismissed] = useState(false);

  const { isLoading, isSuccess, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["system-health"],
    queryFn: fetchSystemHealth,
    retry: 25,
    retryDelay: 800,
  });

  useEffect(() => {
    if (typeof window !== "undefined" && sessionStorage.getItem("codeatlas_booted")) {
      setDismissed(true);
      return;
    }
    if (isSuccess) {
      const timer = setTimeout(() => {
        if (typeof window !== "undefined") {
          sessionStorage.setItem("codeatlas_booted", "1");
        }
        setDismissed(true);
      }, 240);
      return () => clearTimeout(timer);
    }
  }, [isSuccess]);

  if (dismissed) return null;

  return (
    <div
      role="status"
      aria-label="Initializing CODEATLAS"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--atlas-bg-base)] text-[var(--atlas-text-primary)] px-6 text-center"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--atlas-glass-border-strong)] bg-[var(--atlas-ice-soft)] text-[var(--atlas-ice)]">
        <Compass className="h-6 w-6" />
      </div>
      <h1 className="font-display mt-4 text-base tracking-[0.22em] text-[var(--atlas-text-primary)]">
        CODEATLAS
      </h1>
      <p className="mt-1 text-xs text-[var(--atlas-text-muted)]">
        Spatial Telemetry Command Center
      </p>

      {isError ? (
        <div className="mt-6 max-w-sm rounded-xl border border-[var(--atlas-risk)]/40 bg-[var(--atlas-risk-soft)] p-4 text-xs">
          <div className="flex items-center justify-center gap-1.5 font-medium text-[var(--atlas-risk)]">
            <AlertCircle className="h-4 w-4" />
            <span>Local engine failed to respond</span>
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--atlas-text-secondary)]">
            {error instanceof Error
              ? error.message
              : "Could not reach the local FastAPI backend health endpoint."}
          </p>
          <div className="mt-3 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--atlas-ice)]/40 bg-[var(--atlas-ice-soft)] px-3 py-1.5 text-xs font-medium text-[var(--atlas-ice)] hover:bg-[var(--atlas-ice)]/20 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Retry
            </button>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="rounded-lg border border-[var(--atlas-glass-border)] px-3 py-1.5 text-xs text-[var(--atlas-text-muted)] hover:text-[var(--atlas-text-primary)]"
            >
              Continue Offline
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5 flex items-center gap-2 text-[11px] text-[var(--atlas-ice)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{isLoading || isFetching ? "Starting..." : "Ready"}</span>
        </div>
      )}
    </div>
  );
}
