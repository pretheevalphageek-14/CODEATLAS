"use client";

export interface DesktopRuntimeInfo {
  app_name: string;
  app_version: string;
  platform: string;
  is_desktop: boolean;
  backend_url: string;
}

let cachedBackendUrl: string | null = null;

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
    const info = await invoke<DesktopRuntimeInfo>("get_desktop_runtime_info");
    if (info?.backend_url) {
      cachedBackendUrl = info.backend_url;
    }
    return info;
  } catch {
    return null;
  }
}

export async function resolveBackendUrl(): Promise<string> {
  if (cachedBackendUrl) return cachedBackendUrl;
  if (isTauriRuntime()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const url = await invoke<string>("get_backend_url");
      if (url) {
        cachedBackendUrl = url.replace(/\/$/, "");
        return cachedBackendUrl;
      }
    } catch {
      // fall through to env default
    }
  }
  return (
    process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000"
  );
}

export async function pickLocalFolder(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Open Local Project Folder",
  });
  if (typeof selected === "string") return selected;
  return null;
}

export async function saveMarkdownFile(
  defaultFileName: string,
  content: string
): Promise<boolean> {
  if (isTauriRuntime()) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { writeTextFile } = await import("@tauri-apps/plugin-fs");
    const targetPath = await save({
      defaultPath: defaultFileName,
      filters: [{ name: "Markdown", extensions: ["md"] }],
    });
    if (!targetPath) return false;
    await writeTextFile(targetPath, content);
    return true;
  }

  const blob = new Blob([content], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = defaultFileName;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export async function savePngFile(
  defaultFileName: string,
  dataUrl: string
): Promise<boolean> {
  const res = await fetch(dataUrl);
  const buf = new Uint8Array(await res.arrayBuffer());

  if (isTauriRuntime()) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { writeFile } = await import("@tauri-apps/plugin-fs");
    const targetPath = await save({
      defaultPath: defaultFileName,
      filters: [{ name: "PNG Image", extensions: ["png"] }],
    });
    if (!targetPath) return false;
    await writeFile(targetPath, buf);
    return true;
  }

  const blob = new Blob([buf], { type: "image/png" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = defaultFileName;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export async function sendDesktopNotification(
  title: string,
  body: string
): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const {
      isPermissionGranted,
      requestPermission,
      sendNotification,
    } = await import("@tauri-apps/plugin-notification");
    let granted = await isPermissionGranted();
    if (!granted) {
      const perm = await requestPermission();
      granted = perm === "granted";
    }
    if (granted) {
      sendNotification({ title, body });
    }
  } catch {
    // ignore notification failures
  }
}
