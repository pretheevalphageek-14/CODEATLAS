import { AppShell } from "@/components/layout/app-shell";
import { DashboardOverview } from "@/components/dashboard/dashboard-overview";

export default function DashboardPage() {
  return (
    <AppShell breadcrumb="Command Center" showDomeControls lockViewport>
      <DashboardOverview />
    </AppShell>
  );
}
