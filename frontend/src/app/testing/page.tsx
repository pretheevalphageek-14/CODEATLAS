import { AppShell } from "@/components/layout/app-shell";
import { TestingRefactorStudio } from "@/components/testing/testing-refactor-studio";

export default function TestingPage() {
  return (
    <AppShell breadcrumb="Testing & Refactoring" denseOverlay>
      <TestingRefactorStudio />
    </AppShell>
  );
}
