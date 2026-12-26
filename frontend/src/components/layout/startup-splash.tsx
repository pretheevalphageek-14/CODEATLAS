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
      }, 280);
      return () => clearTimeout(timer);
    }
  }, [isSuccess, isError]);

  if (dismissed) return null;

  return (
    <div
      role="status"
      aria-label="Initializing CODEATLAS"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#09090b] text-zinc-100"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/15 text-blue-400">
        <Compass className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-base font-semibold tracking-tight text-zinc-100">
        CODEATLAS
      </h1>
      <p className="mt-1 text-xs text-zinc-500">
        Navigate. Understand. Debug. Build.
      </p>
      <div className="mt-5 flex items-center gap-2 text-[11px] font-mono text-zinc-400">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" />
        <span>{isLoading ? "Initializing workspace & local engine..." : "Ready"}</span>
      </div>
    </div>
  );
}
