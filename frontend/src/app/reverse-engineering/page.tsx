import { AppShell } from "@/components/layout/app-shell";
import { ReverseEngineeringStudio } from "@/components/reverse-engineering/reverse-engineering-studio";

export default function ReverseEngineeringPage() {
  return (
    <AppShell breadcrumb="Reverse Engineering Studio" denseOverlay>
      <ReverseEngineeringStudio />
    </AppShell>
  );
}
