import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { DashboardOverview } from "@/components/dashboard/dashboard-overview";

vi.mock("@/lib/api", () => ({
  fetchSystemHealth: vi.fn().mockResolvedValue({
    status: "healthy",
    service: "CODEATLAS API",
    version: "0.2.0",
    environment: "development",
    phase: "01-foundation",
    timestamp: "2026-12-25T10:00:00Z",
    dependencies: {
      postgresql: { status: "configured", detail: "Database URL configured" },
      redis: { status: "configured", detail: "Redis URL configured" },
      qdrant: { status: "configured", detail: "Qdrant URL configured" },
    },
  }),
  fetchRepositories: vi.fn().mockResolvedValue([]),
  fetchGlobalIndexingOverview: vi.fn().mockResolvedValue({
    total_indexed_files: 0,
    total_chunks: 0,
    total_dependencies: 0,
    recent_jobs: [],
  }),
  fetchGlobalAnalytics: vi.fn().mockResolvedValue({
    total_repositories: 0,
    total_indexed_files: 0,
    total_detected_issues: 0,
    average_health_score: null,
  }),
}));

describe("DashboardOverview", () => {
  it("renders honest empty states and live backend health", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <DashboardOverview />
      </QueryClientProvider>
    );

    expect(
      screen.getByText("Developer Intelligence Overview")
    ).toBeInTheDocument();
    expect(screen.getByText("Connected Repositories")).toBeInTheDocument();
    expect(screen.getByText("No repositories connected")).toBeInTheDocument();

    expect(await screen.findByText("CODEATLAS API")).toBeInTheDocument();
    expect(screen.getByText("v0.2.0")).toBeInTheDocument();
  });
});
