import { BehavioralIntelligencePanel } from "@/components/behavioral/behavioral-intelligence-panel";
import { AppShell } from "@/components/layout/app-shell";

export default function BehavioralPage() {
  return (
    <AppShell breadcrumb="Behavioral Intelligence" denseOverlay>
      <BehavioralIntelligencePanel />
    </AppShell>
  );
}
