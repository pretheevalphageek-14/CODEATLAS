"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  FolderGit2,
  Layers,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useState } from "react";
import { GlassPanel } from "@/components/ui/glass-panel";
import {
  createWorkspace,
  deleteWorkspace,
  exportWorkspaceBackup,
  fetchRepositories,
  fetchWorkspaces,
  restoreWorkspaceBackup,
  updateWorkspace,
  type WorkspaceOut,
} from "@/lib/api";
import { useUIStore } from "@/store/ui-store";

export function WorkspaceManager() {
  const queryClient = useQueryClient();
  const { setSelectedRepoId } = useUIStore();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedRepoIds, setSelectedRepoIds] = useState<number[]>([]);
  const [layoutMode, setLayoutMode] = useState<"standard" | "split">("standard");
  const [restoreJson, setRestoreJson] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const { data: repos = [] } = useQuery({
    queryKey: ["repositories"],
    queryFn: fetchRepositories,
  });

  const { data: workspaces = [], isLoading } = useQuery({
    queryKey: ["workspaces"],
    queryFn: fetchWorkspaces,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createWorkspace({
        name: name.trim(),
        description: description.trim(),
        repository_ids: selectedRepoIds,
        active_repository_id: selectedRepoIds[0] ?? null,
        layout_mode: layoutMode,
      }),
    onSuccess: async () => {
      setName("");
      setDescription("");
      setSelectedRepoIds([]);
      setStatusMsg("Workspace created.");
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });

  const activateMutation = useMutation({
    mutationFn: async (ws: WorkspaceOut) => {
      if (ws.active_repository_id !== null) {
        setSelectedRepoId(ws.active_repository_id);
      } else if (ws.repository_ids.length > 0) {
        setSelectedRepoId(ws.repository_ids[0]);
      }
      return updateWorkspace(ws.id, { layout_mode: ws.layout_mode });
    },
    onSuccess: (ws) => {
      setStatusMsg(`Activated workspace "${ws.name}".`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteWorkspace(id),
    onSuccess: async () => {
      setStatusMsg("Workspace deleted.");
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: async () => {
      const parsed = JSON.parse(restoreJson);
      const ws = parsed.workspace ?? parsed;
      return restoreWorkspaceBackup({
        name: String(ws.name || "Restored Workspace"),
        description: String(ws.description || ""),
        repository_ids: Array.isArray(ws.repository_ids) ? ws.repository_ids : [],
        active_repository_id: ws.active_repository_id ?? null,
        layout_mode: ws.layout_mode === "split" ? "split" : "standard",
        settings: ws.settings || {},
      });
    },
    onSuccess: async (ws) => {
      setRestoreJson("");
      setStatusMsg(`Restored workspace "${ws.name}".`);
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });

  const handleBackup = async (wsId: number) => {
    const backup = await exportWorkspaceBackup(wsId);
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `codeatlas-workspace-${wsId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg("Workspace backup exported.");
  };

  const toggleRepo = (repoId: number) => {
    setSelectedRepoIds((prev) =>
      prev.includes(repoId) ? prev.filter((id) => id !== repoId) : [...prev, repoId]
    );
  };

  return (
    <div className="space-y-4">
      <GlassPanel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[var(--accent-blue)]/10 text-[var(--accent-blue)]">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-sm uppercase tracking-[0.2em] text-white">
                Multi-Workspace Management
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Group multiple repositories, switch active context, and export/restore workspace backups
              </p>
            </div>
          </div>
          {statusMsg && (
            <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300">
              {statusMsg}
            </span>
          )}
        </div>
      </GlassPanel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <GlassPanel className="p-4 space-y-3">
          <h2 className="font-display text-xs uppercase tracking-wider text-white">
            Create Workspace
          </h2>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Workspace name (e.g. Core Platform)"
            className="h-9 w-full rounded-lg border border-white/10 bg-black/40 px-3 text-xs text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:outline-none"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            className="h-9 w-full rounded-lg border border-white/10 bg-black/40 px-3 text-xs text-white placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:outline-none"
          />
          <div className="flex items-center gap-2 text-xs text-white">
            <span>Layout:</span>
            <select
              aria-label="Workspace layout mode"
              value={layoutMode}
              onChange={(e) =>
                setLayoutMode(e.target.value as "standard" | "split")
              }
              className="rounded border border-white/10 bg-black/40 px-2.5 py-1 text-xs text-white"
            >
              <option value="standard">Standard</option>
              <option value="split">Split-Panel</option>
            </select>
          </div>
          <div>
            <p className="text-[11px] uppercase text-[var(--text-muted)] mb-1.5">
              Attach Repositories ({selectedRepoIds.length} selected)
            </p>
            <div className="max-h-36 overflow-y-auto space-y-1">
              {repos.map((r) => (
                <label
                  key={r.id}
                  className="flex items-center gap-2 rounded border border-white/10 bg-black/25 px-2.5 py-1.5 text-xs text-white/90 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedRepoIds.includes(r.id)}
                    onChange={() => toggleRepo(r.id)}
                  />
                  <FolderGit2 className="h-3.5 w-3.5 text-[var(--accent-blue)]" />
                  <span className="truncate">{r.full_name}</span>
                </label>
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={!name.trim() || createMutation.isPending}
            onClick={() => createMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-blue)]/40 bg-[var(--accent-blue)]/20 px-4 py-1.5 text-xs text-white hover:bg-[var(--accent-blue)]/30 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Workspace
          </button>
        </GlassPanel>

        <GlassPanel className="p-4 space-y-3">
          <h2 className="font-display text-xs uppercase tracking-wider text-white">
            Saved Workspaces
          </h2>
          {isLoading ? (
            <div className="flex items-center gap-2 py-8 text-xs text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading workspaces...
            </div>
          ) : workspaces.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              No workspaces saved yet. Create one to group repositories.
            </p>
          ) : (
            <div className="space-y-2">
              {workspaces.map((ws) => (
                <div
                  key={ws.id}
                  className="rounded-lg border border-white/10 bg-black/25 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-white">{ws.name}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {ws.repository_ids.length} repo(s) · layout: {ws.layout_mode}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => activateMutation.mutate(ws)}
                        className="rounded border border-[var(--accent-blue)]/40 bg-[var(--accent-blue)]/15 px-2.5 py-1 text-[11px] text-white hover:bg-[var(--accent-blue)]/25"
                      >
                        Activate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBackup(ws.id)}
                        title="Export Backup"
                        className="rounded border border-white/15 bg-white/5 p-1.5 text-white hover:bg-white/10"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(ws.id)}
                        title="Delete Workspace"
                        className="rounded border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-white/10 pt-3 space-y-2">
            <h3 className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Restore From Backup JSON
            </h3>
            <textarea
              rows={3}
              value={restoreJson}
              onChange={(e) => setRestoreJson(e.target.value)}
              placeholder='Paste exported workspace backup JSON...'
              className="w-full rounded-lg border border-white/10 bg-black/40 p-2 font-mono text-[11px] text-white placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="button"
              disabled={!restoreJson.trim() || restoreMutation.isPending}
              onClick={() => restoreMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white hover:bg-white/10 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Restore Workspace
            </button>
          </div>
        </GlassPanel>
      </div>
    </div>
  );
}
