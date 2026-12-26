"use client";

export interface DesktopRuntimeInfo {
  app_name: string;
  app_version: string;
  platform: string;
  is_desktop: boolean;
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in (window as unknown as Record<string, unknown>)
  );
}

export async function getDesktopRuntimeInfo(): Promise<DesktopRuntimeInfo | null> {
  if (!isTauriRuntime()) return null;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<DesktopRuntimeInfo>("get_desktop_runtime_info");
  } catch {
    return null;
  }
}
