"use client";

import { useQuery } from "@tanstack/react-query";
import { Compass, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchSystemHealth } from "@/lib/api";

export function StartupSplash() {
  const [dismissed, setDismissed] = useState(false);

  const { isLoading, isSuccess, isError } = useQuery({
    queryKey: ["system-health"],
    queryFn: fetchSystemHealth,
    retry: 0,
  });

  useEffect(() => {
    if (typeof window !== "undefined" && sessionStorage.getItem("codeatlas_booted")) {
      setDismissed(true);
      return;
    }
    if (isSuccess || isError) {
      const timer = setTimeout(() => {
        if (typeof window !== "undefined") {
          sessionStorage.setItem("codeatlas_booted", "1");
        }
        setDismissed(true);
      }, 240);
      return () => clearTimeout(timer);
    }
  }, [isSuccess, isError]);

  if (dismissed) return null;

  return (
    <div
      role="status"
      aria-label="Initializing CODEATLAS"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--atlas-bg-base)] text-[var(--atlas-text-primary)]"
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
      <div className="mt-5 flex items-center gap-2 text-[11px] text-[var(--atlas-ice)]">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span>{isLoading ? "Initializing local telemetry..." : "Ready"}</span>
      </div>
    </div>
  );
}
