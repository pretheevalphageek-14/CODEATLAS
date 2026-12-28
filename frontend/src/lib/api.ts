import { resolveBackendUrl } from "@/lib/desktop";

export interface ServiceCheck {
  status: "configured" | "unconfigured" | "reachable" | "unreachable";
  detail: string;
}

export interface HealthResponse {
  status: "healthy" | "degraded";
  service: string;
  version: string;
  environment: string;
  phase: string;
  timestamp: string;
  dependencies: Record<string, ServiceCheck>;
}

export interface UserOut {
  id: number;
  username: string;
  email: string | null;
  avatar_url: string | null;
  github_login: string | null;
}

export interface AuthStatusResponse {
  authenticated: boolean;
  github_oauth_configured: boolean;
  user: UserOut | null;
}

export interface RepositoryOut {
  id: number;
  owner: string;
  name: string;
  full_name: string;
  source_type?: string;
  local_path?: string | null;
  excluded_dirs?: string;
  description: string | null;
  html_url: string;
  default_branch: string;
  selected_branch: string;
  primary_language: string | null;
  is_private: boolean;
  stars_count: number;
  forks_count: number;
  open_issues_count: number;
  indexing_status: string;
  created_at: string;
  updated_at: string;
}

export interface GitHubRemoteRepoOut {
  github_repo_id: number;
  full_name: string;
  owner: string;
  name: string;
  description: string | null;
  html_url: string;
  default_branch: string;
  primary_language: string | null;
  is_private: boolean;
  stars_count: number;
  forks_count: number;
}

export interface BranchOut {
  name: string;
  commit_sha: string;
  is_protected: boolean;
}

export interface FileTreeNode {
  path: string;
  name: string;
  type: "blob" | "tree";
  size: number | null;
  sha: string;
}

export interface FileTreeResponse {
  repository_id: number;
  full_name: string;
  branch: string;
  truncated: boolean;
  entries: FileTreeNode[];
}

export interface FileContentResponse {
  repository_id: number;
  path: string;
  branch: string;
  size: number;
  encoding: string;
  content: string;
}

export interface CommitOut {
  sha: string;
  message: string;
  author_name: string;
  author_login: string | null;
  committed_at: string;
  html_url: string;
}

export interface LanguagesResponse {
  repository_id: number;
  languages: Record<string, number>;
}

export interface IndexingJobOut {
  id: number;
  repository_id: number;
  branch: string;
  status: string;
  incremental: boolean;
  total_files: number;
  processed_files: number;
  skipped_files: number;
  chunks_created: number;
  dependencies_extracted: number;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface CodeChunkOut {
  id: number;
  file_path: string;
  language: string;
  symbol_name: string;
  symbol_type: string;
  start_line: number;
  end_line: number;
  content: string;
}

export interface FileDependencyOut {
  id: number;
  source_path: string;
  target_module: string;
  dependency_type: string;
  is_internal: boolean;
  resolved_path: string | null;
}

export interface RepositoryIntelligenceSummary {
  repository_id: number;
  indexed_files: number;
  total_chunks: number;
  total_dependencies: number;
  languages: Record<string, number>;
  latest_job: IndexingJobOut | null;
}

export interface GlobalIndexingOverview {
  total_indexed_files: number;
  total_chunks: number;
  total_dependencies: number;
  recent_jobs: IndexingJobOut[];
}

export interface AIStatusResponse {
  openai_configured: boolean;
  chat_model: string;
  embedding_model: string;
  embedding_dim: number;
  qdrant_url: string;
  qdrant_collection: string;
  qdrant_reachable: boolean;
}

export interface SourceCitation {
  file_path: string;
  start_line: number;
  end_line: number;
  symbol_name: string;
  retrieval_source: string;
}

export interface MessageOut {
  id: number;
  conversation_id: number;
  role: string;
  content: string;
  citations: SourceCitation[];
  follow_ups: string[];
  created_at: string;
}

export interface ConversationOut {
  id: number;
  repository_id: number;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetailOut extends ConversationOut {
  messages: MessageOut[];
}

export interface ArchitectureNode {
  id: string;
  label: string;
  module: string;
  language: string;
  line_count: number;
  symbol_count: number;
}

export interface ArchitectureEdge {
  id: string;
  source: string;
  target: string;
  relationship: "direct" | "inferred";
  label: string;
}

export interface ArchitectureGraphResponse {
  repository_id: number;
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
  circular_dependencies: { cycle: string[] }[];
  modules: string[];
}

export type ArchitectureViewLevel = "file" | "module" | "call_graph" | "inheritance";

export interface MultiLevelNode {
  id: string;
  label: string;
  group: string;
  kind: string;
  file_path: string | null;
  start_line: number | null;
}

export interface MultiLevelEdge {
  id: string;
  source: string;
  target: string;
  edge_type: string;
  confidence: string;
  weight: number;
}

export interface MultiLevelArchitectureResponse {
  repository_id: number;
  level: ArchitectureViewLevel;
  nodes: MultiLevelNode[];
  edges: MultiLevelEdge[];
}

export interface BugFindingOut {
  id: number;
  repository_id: number;
  file_path: string;
  line_number: number;
  title: string;
  description: string;
  severity: string;
  evidence: string;
  suggested_correction: string;
  verification_status: string;
  rule_id: string;
  created_at: string;
}

export interface PullRequestSummaryOut {
  number: number;
  title: string;
  state: string;
  author_login: string;
  html_url: string;
  created_at: string;
}

export interface ReviewFindingItem {
  file_path: string;
  severity: string;
  category: string;
  message: string;
}

export interface PullRequestReviewOut {
  id: number;
  repository_id: number;
  pr_number: number;
  pr_title: string;
  author_login: string;
  risk_level: string;
  summary: string;
  findings: ReviewFindingItem[];
  changed_files_count: number;
  created_at: string;
}

export interface SecurityFindingOut {
  id: number;
  repository_id: number;
  file_path: string;
  line_number: number;
  category: string;
  title: string;
  description: string;
  severity: string;
  evidence: string;
  remediation: string;
  verification_status: string;
  created_at: string;
}

export interface GeneratedDocumentOut {
  id: number;
  repository_id: number;
  doc_type: string;
  title: string;
  content_markdown: string;
  created_at: string;
}

export interface RepositoryAnalyticsOut {
  repository_id: number;
  health_score: number | null;
  health_formula: string;
  indexed_files: number;
  total_lines: number;
  total_chunks: number;
  avg_lines_per_symbol: number;
  bug_counts_by_severity: Record<string, number>;
  security_counts_by_severity: Record<string, number>;
  circular_dependencies_count: number;
  language_distribution: Record<string, number>;
}

export interface GlobalAnalyticsOverview {
  total_repositories: number;
  total_indexed_files: number;
  total_detected_issues: number;
  average_health_score: number | null;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = await resolveBackendUrl();
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const err = (await response.json()) as { detail?: string };
      if (err?.detail) message = err.detail;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export function fetchSystemHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/api/v1/health");
}

export function fetchAuthStatus(): Promise<AuthStatusResponse> {
  return apiRequest<AuthStatusResponse>("/api/v1/auth/status");
}

export function fetchGitHubLoginUrl(): Promise<{ authorize_url: string; state: string }> {
  return apiRequest<{ authorize_url: string; state: string }>("/api/v1/auth/github/login");
}

export function logoutUser(): Promise<{ status: string }> {
  return apiRequest<{ status: string }>("/api/v1/auth/logout", { method: "POST" });
}

export function fetchRepositories(): Promise<RepositoryOut[]> {
  return apiRequest<RepositoryOut[]>("/api/v1/repositories");
}

export function fetchGitHubRemoteRepos(): Promise<GitHubRemoteRepoOut[]> {
  return apiRequest<GitHubRemoteRepoOut[]>("/api/v1/repositories/github");
}

export function connectRepository(
  repository: string,
  branch?: string
): Promise<RepositoryOut> {
  return apiRequest<RepositoryOut>("/api/v1/repositories", {
    method: "POST",
    body: JSON.stringify({ repository, branch }),
  });
}

export function fetchRepository(repoId: number | string): Promise<RepositoryOut> {
  return apiRequest<RepositoryOut>(`/api/v1/repositories/${repoId}`);
}

export function deleteRepository(repoId: number): Promise<void> {
  return apiRequest<void>(`/api/v1/repositories/${repoId}`, { method: "DELETE" });
}

export function fetchBranches(repoId: number | string): Promise<BranchOut[]> {
  return apiRequest<BranchOut[]>(`/api/v1/repositories/${repoId}/branches`);
}

export function selectBranch(
  repoId: number | string,
  branch: string
): Promise<RepositoryOut> {
  return apiRequest<RepositoryOut>(`/api/v1/repositories/${repoId}/branch`, {
    method: "PATCH",
    body: JSON.stringify({ branch }),
  });
}

export function fetchRepositoryTree(
  repoId: number | string,
  branch?: string
): Promise<FileTreeResponse> {
  const query = branch ? `?branch=${encodeURIComponent(branch)}` : "";
  return apiRequest<FileTreeResponse>(`/api/v1/repositories/${repoId}/tree${query}`);
}

export function fetchFileContent(
  repoId: number | string,
  path: string,
  branch?: string
): Promise<FileContentResponse> {
  const params = new URLSearchParams({ path });
  if (branch) params.set("branch", branch);
  return apiRequest<FileContentResponse>(
    `/api/v1/repositories/${repoId}/file?${params.toString()}`
  );
}

export function fetchCommits(
  repoId: number | string,
  branch?: string
): Promise<CommitOut[]> {
  const query = branch ? `?branch=${encodeURIComponent(branch)}` : "";
  return apiRequest<CommitOut[]>(`/api/v1/repositories/${repoId}/commits${query}`);
}

export function fetchLanguages(repoId: number | string): Promise<LanguagesResponse> {
  return apiRequest<LanguagesResponse>(`/api/v1/repositories/${repoId}/languages`);
}

export function fetchGlobalIndexingOverview(): Promise<GlobalIndexingOverview> {
  return apiRequest<GlobalIndexingOverview>("/api/v1/indexing/overview");
}

export function startRepositoryIndexing(
  repoId: number | string,
  incremental = true
): Promise<IndexingJobOut> {
  return apiRequest<IndexingJobOut>(`/api/v1/repositories/${repoId}/index`, {
    method: "POST",
    body: JSON.stringify({ incremental }),
  });
}

export function cancelIndexingJob(
  repoId: number | string,
  jobId: number
): Promise<IndexingJobOut> {
  return apiRequest<IndexingJobOut>(
    `/api/v1/repositories/${repoId}/indexing/jobs/${jobId}/cancel`,
    { method: "POST" }
  );
}

export function fetchRepositoryIntelligence(
  repoId: number | string
): Promise<RepositoryIntelligenceSummary> {
  return apiRequest<RepositoryIntelligenceSummary>(
    `/api/v1/repositories/${repoId}/intelligence`
  );
}

export function fetchCodeChunks(
  repoId: number | string
): Promise<CodeChunkOut[]> {
  return apiRequest<CodeChunkOut[]>(
    `/api/v1/repositories/${repoId}/chunks?limit=100`
  );
}

export function fetchFileDependencies(
  repoId: number | string
): Promise<FileDependencyOut[]> {
  return apiRequest<FileDependencyOut[]>(
    `/api/v1/repositories/${repoId}/dependencies?limit=100`
  );
}

export function fetchAIStatus(): Promise<AIStatusResponse> {
  return apiRequest<AIStatusResponse>("/api/v1/ai/status");
}

export function fetchConversations(repoId?: number): Promise<ConversationOut[]> {
  const q = repoId ? `?repository_id=${repoId}` : "";
  return apiRequest<ConversationOut[]>(`/api/v1/assistant/conversations${q}`);
}

export function createConversation(
  repositoryId: number,
  title: string
): Promise<ConversationOut> {
  return apiRequest<ConversationOut>("/api/v1/assistant/conversations", {
    method: "POST",
    body: JSON.stringify({ repository_id: repositoryId, title }),
  });
}

export function fetchConversation(id: number): Promise<ConversationDetailOut> {
  return apiRequest<ConversationDetailOut>(`/api/v1/assistant/conversations/${id}`);
}

export type AssistantReasoningMode = "standard" | "architecture" | "debugging";

export function askAssistant(
  conversationId: number,
  question: string,
  options?: { focusFile?: string; reasoningMode?: AssistantReasoningMode }
): Promise<MessageOut> {
  return apiRequest<MessageOut>(
    `/api/v1/assistant/conversations/${conversationId}/messages`,
    {
      method: "POST",
      body: JSON.stringify({
        question,
        focus_file: options?.focusFile?.trim() || null,
        reasoning_mode: options?.reasoningMode || "standard",
      }),
    }
  );
}

export function fetchArchitectureGraph(
  repoId: number | string
): Promise<ArchitectureGraphResponse> {
  return apiRequest<ArchitectureGraphResponse>(
    `/api/v1/repositories/${repoId}/architecture`
  );
}

export function fetchMultiLevelArchitecture(
  repoId: number | string,
  level: ArchitectureViewLevel
): Promise<MultiLevelArchitectureResponse> {
  return apiRequest<MultiLevelArchitectureResponse>(
    `/api/v1/repositories/${repoId}/architecture/levels?level=${level}`
  );
}

export function scanBugs(repoId: number | string): Promise<BugFindingOut[]> {
  return apiRequest<BugFindingOut[]>(`/api/v1/repositories/${repoId}/bugs/scan`, {
    method: "POST",
  });
}

export function fetchBugs(repoId: number | string): Promise<BugFindingOut[]> {
  return apiRequest<BugFindingOut[]>(`/api/v1/repositories/${repoId}/bugs`);
}

export function fetchPullRequests(
  repoId: number | string
): Promise<PullRequestSummaryOut[]> {
  return apiRequest<PullRequestSummaryOut[]>(
    `/api/v1/repositories/${repoId}/reviews/pulls`
  );
}

export function analyzePullRequest(
  repoId: number | string,
  prNumber: number
): Promise<PullRequestReviewOut> {
  return apiRequest<PullRequestReviewOut>(
    `/api/v1/repositories/${repoId}/reviews/analyze`,
    {
      method: "POST",
      body: JSON.stringify({ pr_number: prNumber }),
    }
  );
}

export function fetchStoredReviews(
  repoId: number | string
): Promise<PullRequestReviewOut[]> {
  return apiRequest<PullRequestReviewOut[]>(`/api/v1/repositories/${repoId}/reviews`);
}

export function scanSecurity(
  repoId: number | string
): Promise<SecurityFindingOut[]> {
  return apiRequest<SecurityFindingOut[]>(
    `/api/v1/repositories/${repoId}/security/scan`,
    { method: "POST" }
  );
}

export function fetchSecurityFindings(
  repoId: number | string
): Promise<SecurityFindingOut[]> {
  return apiRequest<SecurityFindingOut[]>(
    `/api/v1/repositories/${repoId}/security`
  );
}

export function generateDocumentation(
  repoId: number | string,
  docType: string
): Promise<GeneratedDocumentOut> {
  return apiRequest<GeneratedDocumentOut>(
    `/api/v1/repositories/${repoId}/documentation/generate`,
    {
      method: "POST",
      body: JSON.stringify({ doc_type: docType }),
    }
  );
}

export function fetchDocumentation(
  repoId: number | string
): Promise<GeneratedDocumentOut[]> {
  return apiRequest<GeneratedDocumentOut[]>(
    `/api/v1/repositories/${repoId}/documentation`
  );
}

export function fetchGlobalAnalytics(): Promise<GlobalAnalyticsOverview> {
  return apiRequest<GlobalAnalyticsOverview>("/api/v1/analytics/overview");
}

export function fetchRepositoryAnalytics(
  repoId: number | string
): Promise<RepositoryAnalyticsOut> {
  return apiRequest<RepositoryAnalyticsOut>(
    `/api/v1/repositories/${repoId}/analytics`
  );
}

export function openLocalProject(
  path: string,
  excludedDirs: string[] = []
): Promise<RepositoryOut> {
  return apiRequest<RepositoryOut>("/api/v1/local-projects/open", {
    method: "POST",
    body: JSON.stringify({ path, excluded_dirs: excludedDirs }),
  });
}

export interface ManifestPreviewOut {
  repository_id: number;
  branch: string;
  total_indexable: number;
  added: number;
  modified: number;
  unchanged: number;
  removed: number;
}

export interface KGNodeOut {
  id: number;
  node_key: string;
  node_type: string;
  name: string;
  file_path: string | null;
  language: string | null;
  start_line: number | null;
  end_line: number | null;
}

export interface KGEdgeOut {
  id: number;
  source_key: string;
  target_key: string;
  edge_type: string;
  confidence: string;
  line_number: number | null;
}

export interface KnowledgeGraphResponse {
  repository_id: number;
  node_counts: Record<string, number>;
  edge_counts: Record<string, number>;
  nodes: KGNodeOut[];
  edges: KGEdgeOut[];
}

export interface KGNeighborsResponse {
  repository_id: number;
  node: KGNodeOut;
  incoming: KGEdgeOut[];
  outgoing: KGEdgeOut[];
}

export function fetchRecentProjects(): Promise<RepositoryOut[]> {
  return apiRequest<RepositoryOut[]>("/api/v1/local-projects/recent");
}

export function updateRepositoryExclusions(
  repoId: number | string,
  excludedDirs: string[]
): Promise<RepositoryOut> {
  return apiRequest<RepositoryOut>(`/api/v1/repositories/${repoId}/exclusions`, {
    method: "PATCH",
    body: JSON.stringify({ excluded_dirs: excludedDirs }),
  });
}

export function fetchManifestPreview(
  repoId: number | string,
  branch?: string
): Promise<ManifestPreviewOut> {
  const q = branch ? `?branch=${encodeURIComponent(branch)}` : "";
  return apiRequest<ManifestPreviewOut>(
    `/api/v1/repositories/${repoId}/ingestion/preview${q}`
  );
}

export function fetchKnowledgeGraph(
  repoId: number | string,
  nodeType?: string,
  search?: string
): Promise<KnowledgeGraphResponse> {
  const params = new URLSearchParams();
  if (nodeType) params.set("node_type", nodeType);
  if (search) params.set("search", search);
  const qs = params.toString() ? `?${params.toString()}` : "";
  return apiRequest<KnowledgeGraphResponse>(
    `/api/v1/repositories/${repoId}/knowledge-graph${qs}`
  );
}

export function rebuildKnowledgeGraph(
  repoId: number | string
): Promise<KnowledgeGraphResponse> {
  return apiRequest<KnowledgeGraphResponse>(
    `/api/v1/repositories/${repoId}/knowledge-graph/rebuild`,
    { method: "POST" }
  );
}

export function fetchKGNeighbors(
  repoId: number | string,
  nodeKey: string
): Promise<KGNeighborsResponse> {
  return apiRequest<KGNeighborsResponse>(
    `/api/v1/repositories/${repoId}/knowledge-graph/neighbors?node_key=${encodeURIComponent(
      nodeKey
    )}`
  );
}

export type ReverseEngineeringScanMode =
  | "quick_scan"
  | "deep_analysis"
  | "forensic_analysis";

export interface TechStackItem {
  name: string;
  category: string;
  confidence: string;
  evidence: string[];
}

export interface ArchitectureLayerSummary {
  layer: string;
  file_count: number;
  sample_files: string[];
}

export interface ArchitectureReconstruction {
  total_files: number;
  total_symbols: number;
  total_kg_nodes: number;
  total_kg_edges: number;
  entry_points: string[];
  hub_files: string[];
  circular_dependencies: string[][];
  layers: ArchitectureLayerSummary[];
}

export interface DiscoveredEndpoint {
  method: string;
  path: string;
  handler: string;
  file_path: string;
  line_number: number;
  framework: string;
}

export interface DatabaseModelSummary {
  model_name: string;
  table_name: string | null;
  orm: string;
  file_path: string;
  line_number: number;
  fields: string[];
}

export interface ExecutionFlowTrace {
  entry_point: string;
  flow_type: string;
  steps: string[];
  depth: number;
}

export interface ForensicFinding {
  finding_id: string;
  title: string;
  severity: "low" | "medium" | "high" | "critical";
  category: string;
  file_path: string | null;
  description: string;
  evidence: string;
}

export interface ReverseEngineeringReport {
  id: number;
  repository_id: number;
  scan_mode: ReverseEngineeringScanMode;
  status: string;
  summary: string;
  tech_stack: TechStackItem[];
  architecture: ArchitectureReconstruction;
  api_endpoints: DiscoveredEndpoint[];
  database_models: DatabaseModelSummary[];
  execution_flows: ExecutionFlowTrace[];
  forensic_findings: ForensicFinding[];
  markdown_report: string;
  created_at: string;
}

export function runReverseEngineeringScan(
  repoId: number | string,
  scanMode: ReverseEngineeringScanMode,
  focusPath?: string
): Promise<ReverseEngineeringReport> {
  return apiRequest<ReverseEngineeringReport>(
    `/api/v1/repositories/${repoId}/reverse-engineering/scan`,
    {
      method: "POST",
      body: JSON.stringify({
        scan_mode: scanMode,
        focus_path: focusPath || null,
      }),
    }
  );
}

export function fetchReverseEngineeringReports(
  repoId: number | string
): Promise<ReverseEngineeringReport[]> {
  return apiRequest<ReverseEngineeringReport[]>(
    `/api/v1/repositories/${repoId}/reverse-engineering/reports`
  );
}

export interface BehavioralHotspot {
  file_path: string;
  symbol_name: string;
  symbol_type: string;
  start_line: number;
  end_line: number;
  branch_score: number;
  is_async: boolean;
  side_effects: string[];
}

export interface BehavioralFlowSummary {
  root_key: string;
  root_label: string;
  flow_kind: string;
  hop_count: number;
  steps: string[];
  contains_async: boolean;
  side_effects: string[];
}

export interface BehavioralOverviewResponse {
  repository_id: number;
  status: string;
  summary: string;
  total_symbols_analyzed: number;
  async_symbol_count: number;
  side_effect_symbol_count: number;
  entry_flows: BehavioralFlowSummary[];
  complexity_hotspots: BehavioralHotspot[];
  traceable_targets: string[];
}

export interface BehavioralTraceHop {
  depth: number;
  source_key: string;
  target_key: string;
  edge_type: string;
}

export interface BehavioralTraceResponse {
  repository_id: number;
  target_key: string;
  direction: "downstream" | "upstream";
  visited_nodes: string[];
  hops: BehavioralTraceHop[];
  reached_side_effects: string[];
}

export function fetchBehavioralOverview(
  repoId: number | string
): Promise<BehavioralOverviewResponse> {
  return apiRequest<BehavioralOverviewResponse>(
    `/api/v1/repositories/${repoId}/behavioral/overview`
  );
}

export function traceBehavioralPath(
  repoId: number | string,
  targetKey: string,
  direction: "downstream" | "upstream" = "downstream",
  maxDepth = 4
): Promise<BehavioralTraceResponse> {
  return apiRequest<BehavioralTraceResponse>(
    `/api/v1/repositories/${repoId}/behavioral/trace`,
    {
      method: "POST",
      body: JSON.stringify({
        target_key: targetKey,
        direction,
        max_depth: maxDepth,
      }),
    }
  );
}

export type AgentRole =
  | "architecture_analyst"
  | "bug_hunter"
  | "refactor_planner"
  | "security_auditor"
  | "documentation_specialist"
  | "performance_specialist"
  | "testing_specialist";

export interface AgentToolStep {
  step_index: number;
  tool_name: string;
  tool_input: string;
  observation: string;
}

export interface SandboxedPatchProposal {
  file_path: string;
  rationale: string;
  diff_preview: string;
  applied_to_host: boolean;
}

export interface AgentRunResponse {
  id: number;
  repository_id: number;
  agent_role: string;
  goal: string;
  status: string;
  steps: AgentToolStep[];
  proposed_patches: SandboxedPatchProposal[];
  final_summary: string;
  permission_tier?: string;
  approval_status?: string;
  estimated_tokens?: number;
  created_at: string;
}

export function runAutonomousAgent(
  repoId: number | string,
  agentRole: AgentRole,
  goal: string,
  maxSteps = 4
): Promise<AgentRunResponse> {
  return apiRequest<AgentRunResponse>(
    `/api/v1/repositories/${repoId}/agents/run`,
    {
      method: "POST",
      body: JSON.stringify({
        agent_role: agentRole,
        goal,
        max_steps: maxSteps,
      }),
    }
  );
}

export function fetchAgentRuns(
  repoId: number | string
): Promise<AgentRunResponse[]> {
  return apiRequest<AgentRunResponse[]>(
    `/api/v1/repositories/${repoId}/agents/runs`
  );
}

export interface BugDebugContextOut {
  repository_id: number;
  file_path: string;
  findings: BugFindingOut[];
  imported_by: string[];
  imports_or_calls: string[];
  debug_steps: string[];
}

export function analyzeLocalDiff(
  repoId: number | string,
  title: string,
  diffText: string
): Promise<PullRequestReviewOut> {
  return apiRequest<PullRequestReviewOut>(
    `/api/v1/repositories/${repoId}/reviews/analyze-diff`,
    {
      method: "POST",
      body: JSON.stringify({ title, diff_text: diffText }),
    }
  );
}

export function fetchBugDebugContext(
  repoId: number | string,
  filePath: string
): Promise<BugDebugContextOut> {
  return apiRequest<BugDebugContextOut>(
    `/api/v1/repositories/${repoId}/bugs/debug-context?file_path=${encodeURIComponent(
      filePath
    )}`
  );
}

export interface TestGapItem {
  file_path: string;
  language: string;
  symbol_count: number;
  kg_degree: number;
  suggested_test_path: string;
  reason: string;
}

export interface TestGapOverviewResponse {
  repository_id: number;
  status: string;
  source_files_count: number;
  test_files_count: number;
  untested_candidates: TestGapItem[];
}

export interface GeneratedTestResponse {
  repository_id: number;
  source_file: string;
  suggested_test_path: string;
  framework: string;
  covered_symbols: string[];
  test_code: string;
}

export interface RefactoringOpportunity {
  opportunity_id: string;
  title: string;
  category: string;
  severity: string;
  file_path: string;
  rationale: string;
  impacted_dependents: string[];
  safe_steps: string[];
}

export interface RefactoringPlanResponse {
  repository_id: number;
  status: string;
  opportunities: RefactoringOpportunity[];
}

export function fetchTestGaps(
  repoId: number | string
): Promise<TestGapOverviewResponse> {
  return apiRequest<TestGapOverviewResponse>(
    `/api/v1/repositories/${repoId}/testing/gaps`
  );
}

export function generateTestSkeleton(
  repoId: number | string,
  filePath: string
): Promise<GeneratedTestResponse> {
  return apiRequest<GeneratedTestResponse>(
    `/api/v1/repositories/${repoId}/testing/generate`,
    {
      method: "POST",
      body: JSON.stringify({ file_path: filePath }),
    }
  );
}

export function fetchRefactoringPlan(
  repoId: number | string
): Promise<RefactoringPlanResponse> {
  return apiRequest<RefactoringPlanResponse>(
    `/api/v1/repositories/${repoId}/refactoring/plan`
  );
}

export interface AttackSurfaceExposure {
  vulnerable_file: string;
  finding_count: number;
  highest_severity: string;
  upstream_callers: string[];
}

export interface SecurityCenterOverviewOut {
  repository_id: number;
  total_findings: number;
  external_dependency_count: number;
  severity_counts: Record<string, number>;
  category_counts: Record<string, number>;
  attack_surface: AttackSurfaceExposure[];
}

export function fetchSecurityCenterOverview(
  repoId: number | string
): Promise<SecurityCenterOverviewOut> {
  return apiRequest<SecurityCenterOverviewOut>(
    `/api/v1/repositories/${repoId}/security/overview`
  );
}

export interface CouplingHotspotOut {
  file_path: string;
  fan_in: number;
  fan_out: number;
  total_coupling: number;
}

export interface RepositoryCouplingAnalyticsOut {
  repository_id: number;
  total_kg_nodes: number;
  total_kg_edges: number;
  average_coupling: number;
  top_coupled_files: CouplingHotspotOut[];
  technical_debt_indicators: string[];
}

export function fetchRepositoryCouplingAnalytics(
  repoId: number | string
): Promise<RepositoryCouplingAnalyticsOut> {
  return apiRequest<RepositoryCouplingAnalyticsOut>(
    `/api/v1/repositories/${repoId}/analytics/coupling`
  );
}

export interface GitHubIntegrationStatusOut {
  repository_id: number;
  source_type: string;
  default_branch: string;
  selected_branch: string;
  github_token_connected: boolean;
  webhook_secret_configured: boolean;
  cached_branches_count: number;
  pr_reviews_count: number;
  html_url: string;
}

export function fetchGitHubIntegrationStatus(
  repoId: number | string
): Promise<GitHubIntegrationStatusOut> {
  return apiRequest<GitHubIntegrationStatusOut>(
    `/api/v1/repositories/${repoId}/github/status`
  );
}

export function syncGitHubBranches(
  repoId: number | string
): Promise<BranchOut[]> {
  return apiRequest<BranchOut[]>(
    `/api/v1/repositories/${repoId}/github/sync-branches`,
    { method: "POST" }
  );
}

export interface WorkspaceOut {
  id: number;
  name: string;
  description: string;
  repository_ids: number[];
  active_repository_id: number | null;
  layout_mode: "standard" | "split";
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceBackupOut {
  schema_version: string;
  exported_at: string;
  workspace: WorkspaceOut;
}

export function fetchWorkspaces(): Promise<WorkspaceOut[]> {
  return apiRequest<WorkspaceOut[]>("/api/v1/workspaces");
}

export function createWorkspace(payload: {
  name: string;
  description?: string;
  repository_ids?: number[];
  active_repository_id?: number | null;
  layout_mode?: "standard" | "split";
}): Promise<WorkspaceOut> {
  return apiRequest<WorkspaceOut>("/api/v1/workspaces", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateWorkspace(
  workspaceId: number,
  payload: {
    name?: string;
    description?: string;
    repository_ids?: number[];
    active_repository_id?: number | null;
    layout_mode?: "standard" | "split";
  }
): Promise<WorkspaceOut> {
  return apiRequest<WorkspaceOut>(`/api/v1/workspaces/${workspaceId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteWorkspace(workspaceId: number): Promise<void> {
  return apiRequest<void>(`/api/v1/workspaces/${workspaceId}`, {
    method: "DELETE",
  });
}

export function exportWorkspaceBackup(
  workspaceId: number
): Promise<WorkspaceBackupOut> {
  return apiRequest<WorkspaceBackupOut>(
    `/api/v1/workspaces/${workspaceId}/backup`
  );
}

export function restoreWorkspaceBackup(payload: {
  name: string;
  description?: string;
  repository_ids?: number[];
  active_repository_id?: number | null;
  layout_mode?: "standard" | "split";
  settings?: Record<string, unknown>;
}): Promise<WorkspaceOut> {
  return apiRequest<WorkspaceOut>("/api/v1/workspaces/restore", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function approveAgentRun(
  repoId: number | string,
  runId: number,
  decision: "approved" | "rejected"
): Promise<AgentRunResponse> {
  return apiRequest<AgentRunResponse>(
    `/api/v1/repositories/${repoId}/agents/runs/${runId}/approve`,
    {
      method: "POST",
      body: JSON.stringify({ decision }),
    }
  );
}

export function fetchDuplicateChunks(repoId: number | string) {
  return apiRequest<{ repository_id: number; duplicate_groups: Array<{ fingerprint: string; occurrences: number; locations: Array<{ file_path: string; symbol_name: string; start_line: number; end_line: number }> }> }>(
    `/api/v1/repositories/${repoId}/code-intelligence/duplicates`
  );
}

export function fetchDeadSymbols(repoId: number | string) {
  return apiRequest<{ repository_id: number; dead_symbol_candidates: Array<{ node_key: string; symbol_name: string; file_path: string | null; start_line: number | null; reason: string }> }>(
    `/api/v1/repositories/${repoId}/code-intelligence/dead-code`
  );
}

export function fetchIndexVersions(repoId: number | string) {
  return apiRequest<{ repository_id: number; versions: Array<{ version_id: number; branch: string; status: string; incremental: boolean; processed_files: number; chunks_created: number; created_at: string | null }> }>(
    `/api/v1/repositories/${repoId}/code-intelligence/index-versions`
  );
}

export function fetchPerformanceAnalysis(repoId: number | string) {
  return apiRequest<{ repository_id: number; total_findings: number; findings: Array<{ category: string; severity: string; file_path: string; symbol_name: string; line_number: number; description: string }> }>(
    `/api/v1/repositories/${repoId}/performance/analyze`
  );
}

export function fetchSupplyChain(repoId: number | string) {
  return apiRequest<{ repository_id: number; manifest_files: string[]; external_package_count: number; external_packages: string[] }>(
    `/api/v1/repositories/${repoId}/security/supply-chain`
  );
}

export function suggestCommitMessage(repoId: number | string, diffText: string) {
  return apiRequest<{ commit_message: string; files_detected: string }>(
    `/api/v1/repositories/${repoId}/git/commit-message`,
    { method: "POST", body: JSON.stringify({ diff_text: diffText }) }
  );
}

export function fetchGitChangelog(repoId: number | string) {
  return apiRequest<{ repository_id: number; changelog_markdown: string }>(
    `/api/v1/repositories/${repoId}/git/changelog`
  );
}

export function fetchApiExplorer(repoId: number | string) {
  return apiRequest<{ repository_id: number; endpoint_count: number; endpoints: Array<{ method: string; path: string; handler: string; file_path: string; line_number: number; framework: string }>; openapi_spec: Record<string, unknown> }>(
    `/api/v1/repositories/${repoId}/api-explorer`
  );
}

export function fetchDatabaseIntelligence(repoId: number | string) {
  return apiRequest<{ repository_id: number; model_count: number; models: Array<{ model_name: string; table_name: string | null; orm: string; file_path: string; line_number: number; fields: string[] }> }>(
    `/api/v1/repositories/${repoId}/database-intelligence`
  );
}

export function fetchCodebaseHistory(repoId: number | string) {
  return apiRequest<{ repository_id: number; events: Array<{ kind: string; title: string; detail: string; timestamp: string }> }>(
    `/api/v1/repositories/${repoId}/history`
  );
}

export function compareRepositories(repoA: number | string, repoB: number | string) {
  return apiRequest<{ repository_a: Record<string, unknown>; repository_b: Record<string, unknown> }>(
    `/api/v1/compare?repo_a=${repoA}&repo_b=${repoB}`
  );
}
