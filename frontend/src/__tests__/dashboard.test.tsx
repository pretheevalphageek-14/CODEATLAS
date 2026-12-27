import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { DashboardOverview } from "@/components/dashboard/dashboard-overview";

vi.mock("@/lib/api", () => ({
  fetchSystemHealth: vi.fn().mockResolvedValue({
    status: "healthy",
    service: "CODEATLAS API",
    version: "1.1.0",
    environment: "development",
    phase: "01-foundation",
    timestamp: "2026-12-27T10:00:00Z",
    dependencies: {
      postgresql: { status: "configured", detail: "Database URL configured" },
      redis: { status: "configured", detail: "Redis URL configured" },
      qdrant: { status: "configured", detail: "Qdrant URL configured" },
    },
  }),
  fetchRepositories: vi.fn().mockResolvedValue([]),
  fetchRepositoryIntelligence: vi.fn().mockResolvedValue({
    repository_id: 1,
    indexed_files: 0,
    total_chunks: 0,
    total_dependencies: 0,
    languages: {},
    latest_job: null,
  }),
  fetchRepositoryAnalytics: vi.fn().mockResolvedValue({
    repository_id: 1,
    health_score: null,
    health_formula: "",
    indexed_files: 0,
    total_lines: 0,
    total_chunks: 0,
    avg_lines_per_symbol: 0,
    bug_counts_by_severity: {},
    security_counts_by_severity: {},
    circular_dependencies_count: 0,
    language_distribution: {},
  }),
  fetchArchitectureGraph: vi.fn().mockResolvedValue({
    repository_id: 1,
    nodes: [],
    edges: [],
    circular_dependencies: [],
    modules: [],
  }),
  fetchBugs: vi.fn().mockResolvedValue([]),
  fetchSecurityFindings: vi.fn().mockResolvedValue([]),
  fetchStoredReviews: vi.fn().mockResolvedValue([]),
  fetchCommits: vi.fn().mockResolvedValue([]),
  fetchLanguages: vi.fn().mockResolvedValue({ repository_id: 1, languages: {} }),
  startRepositoryIndexing: vi.fn(),
}));

describe("DashboardOverview", () => {
  it("renders spatial telemetry panels and honest empty states when no repository is connected", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <DashboardOverview />
      </QueryClientProvider>
    );

    expect(screen.getByText("Repository Health")).toBeInTheDocument();
    expect(screen.getByText("N/A")).toBeInTheDocument();
    expect(screen.getByText("Indexed Files")).toBeInTheDocument();
    expect(screen.getByText("AST Chunks")).toBeInTheDocument();
    expect(screen.getByText("Dependencies")).toBeInTheDocument();
    expect(screen.getByText("No repository connected")).toBeInTheDocument();
    expect(screen.getByText("Open folder / Connect GitHub")).toBeInTheDocument();
  });
});
