import { AppShell } from "@/components/layout/app-shell";
import { WorkspaceManager } from "@/components/workspaces/workspace-manager";

export default function WorkspacesPage() {
  return (
    <AppShell breadcrumb="Workspaces" denseOverlay>
      <WorkspaceManager />
    </AppShell>
  );
}
