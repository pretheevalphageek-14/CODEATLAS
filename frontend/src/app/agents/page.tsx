import { AgentWorkspace } from "@/components/agents/agent-workspace";
import { AppShell } from "@/components/layout/app-shell";

export default function AgentsPage() {
  return (
    <AppShell breadcrumb="Autonomous Agents" denseOverlay>
      <AgentWorkspace />
    </AppShell>
  );
}
