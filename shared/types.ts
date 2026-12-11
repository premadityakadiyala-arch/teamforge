// Shared types between frontend and backend

export enum RunStatus {
  PENDING = 'PENDING',
  PLANNING = 'PLANNING',
  ARCHITECTING = 'ARCHITECTING',
  DEVELOPING = 'DEVELOPING',
  REVIEWING = 'REVIEWING',
  FIXING = 'FIXING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  STOPPED = 'STOPPED',
}

export enum AgentRole {
  ORCHESTRATOR = 'ORCHESTRATOR',
  PRODUCT_MANAGER = 'PRODUCT_MANAGER',
  ARCHITECT = 'ARCHITECT',
  DEVELOPER = 'DEVELOPER',
  REVIEWER = 'REVIEWER',
}

export enum AgentStatus {
  PENDING = 'PENDING',
  RUNNING = 'RUNNING',
  DONE = 'DONE',
  FAILED = 'FAILED',
}

export enum AuditAction {
  PLAN_CREATED = 'PLAN_CREATED',
  PLAN_APPROVED = 'PLAN_APPROVED',
  PLAN_REJECTED = 'PLAN_REJECTED',
  FILE_WRITTEN = 'FILE_WRITTEN',
  CHECKER_RAN = 'CHECKER_RAN',
  ZIP_CREATED = 'ZIP_CREATED',
  RUN_STOPPED = 'RUN_STOPPED',
}

export enum RiskLevel {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

export interface User {
  id: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface Run {
  id: string;
  userId: string;
  idea: string;
  status: RunStatus;
  currentTurn: number;
  reviewRounds: number;
  pmPlan?: PlanOutput;
  architectDesign?: ArchitectOutput;
  workspacePath?: string;
  finalZipPath?: string;
  summary?: string;
  createdAt: string;
  updatedAt: string;
  messages?: AgentMessage[];
  toolLogs?: ToolLog[];
  auditLogs?: AuditLog[];
}

export interface AgentMessage {
  id: string;
  runId: string;
  agent: AgentRole;
  content: string;
  turn: number;
  createdAt: string;
}

export interface ToolLog {
  id: string;
  runId: string;
  agent: AgentRole;
  toolName: string;
  input: Record<string, unknown>;
  output?: Record<string, unknown>;
  durationMs: number;
  success: boolean;
  error?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  runId: string;
  action: AuditAction;
  riskLevel: RiskLevel;
  details: Record<string, unknown>;
  approved?: boolean;
  approvedBy?: string;
  createdAt: string;
}

// Agent output types
export interface PlanOutput {
  requirements: Requirement[];
  features: Feature[];
  tasks: Task[];
  clarifyingQuestions?: string[];
}

export interface Requirement {
  id: string;
  description: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface Feature {
  id: string;
  name: string;
  description: string;
  requirements: string[]; // Requirement IDs
}

export interface Task {
  id: string;
  title: string;
  description: string;
  featureId: string;
  type: 'FRONTEND' | 'BACKEND' | 'DATABASE' | 'API' | 'CONFIG';
  estimatedHours?: number;
}

export interface ArchitectOutput {
  techStack: TechStack;
  folderStructure: FolderStructure;
  dataModel: DataModel;
  apiDesign: ApiEndpoint[];
  dependencies: Dependency[];
}

export interface TechStack {
  frontend: string[];
  backend: string[];
  database: string;
  auth: string;
  styling: string;
  buildTool: string;
}

export interface FolderStructure {
  root: FolderNode;
}

export interface FolderNode {
  name: string;
  type: 'folder' | 'file';
  children?: FolderNode[];
  description?: string;
}

export interface DataModel {
  entities: Entity[];
  relationships: Relationship[];
}

export interface Entity {
  name: string;
  fields: Field[];
  indexes?: string[];
}

export interface Field {
  name: string;
  type: string;
  required: boolean;
  unique?: boolean;
  default?: string;
  relation?: string;
}

export interface Relationship {
  from: string;
  to: string;
  type: 'ONE_TO_ONE' | 'ONE_TO_MANY' | 'MANY_TO_MANY';
  field: string;
}

export interface ApiEndpoint {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  path: string;
  description: string;
  requestBody?: Record<string, unknown>;
  response?: Record<string, unknown>;
  authRequired: boolean;
}

export interface Dependency {
  name: string;
  version: string;
  dev: boolean;
  reason: string;
}

// Tool types
export interface WriteFileInput {
  path: string;
  content: string;
}

export interface WriteFileOutput {
  success: boolean;
  path: string;
  size: number;
}

export interface RunCheckerInput {
  path: string;
  language?: 'typescript' | 'tsx' | 'javascript' | 'json' | 'html' | 'css';
}

export interface RunCheckerOutput {
  success: boolean;
  errors: CheckError[];
  warnings: CheckWarning[];
}

export interface CheckError {
  file: string;
  line: number;
  column: number;
  message: string;
  rule?: string;
  severity: 'error' | 'warning';
}

export interface CheckWarning {
  file: string;
  line: number;
  column: number;
  message: string;
  rule?: string;
}

export interface SearchDocsInput {
  query: string;
  maxResults?: number;
}

export interface SearchDocsOutput {
  results: SearchResult[];
}

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

// SSE Event types
export interface SSEEvent {
  type: SSEEventType;
  timestamp: string;
  data: unknown;
}

export enum SSEEventType {
  RUN_STARTED = 'RUN_STARTED',
  RUN_COMPLETED = 'RUN_COMPLETED',
  RUN_FAILED = 'RUN_FAILED',
  RUN_STOPPED = 'RUN_STOPPED',
  AGENT_STARTED = 'AGENT_STARTED',
  AGENT_COMPLETED = 'AGENT_COMPLETED',
  AGENT_FAILED = 'AGENT_FAILED',
  TOOL_CALLED = 'TOOL_CALLED',
  TOOL_COMPLETED = 'TOOL_COMPLETED',
  TOOL_FAILED = 'TOOL_FAILED',
  PLAN_CREATED = 'PLAN_CREATED',
  PLAN_APPROVED = 'PLAN_APPROVED',
  REVIEW_STARTED = 'REVIEW_STARTED',
  REVIEW_COMPLETED = 'REVIEW_COMPLETED',
  REVIEW_ISSUES_FOUND = 'REVIEW_ISSUES_FOUND',
  FIX_STARTED = 'FIX_STARTED',
  FIX_COMPLETED = 'FIX_COMPLETED',
  ZIP_CREATED = 'ZIP_CREATED',
  ERROR = 'ERROR',
}

// API Request/Response types
export interface CreateRunRequest {
  idea: string;
}

export interface CreateRunResponse {
  run: Run;
  sseUrl: string;
}

export interface ApprovePlanRequest {
  plan: PlanOutput;
}

export interface ApprovePlanResponse {
  run: Run;
}

export interface StopRunResponse {
  run: Run;
}

export interface HistoryResponse {
  runs: Run[];
}

export interface WorkspaceFile {
  path: string;
  content: string;
  size: number;
}

export interface WorkspaceTree {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: WorkspaceTree[];
  size?: number;
}

export interface FinalOutput {
  run: Run;
  fileTree: WorkspaceTree;
  files: WorkspaceFile[];
  summary: string;
  unresolvedIssues: ReviewIssue[];
}

export interface ReviewIssue {
  file: string;
  line: number;
  problem: string;
  suggestedFix: string;
  severity: 'error' | 'warning' | 'info';
}

// Anthropic API types
export interface ToolCall {
  name: string;
  input: Record<string, unknown>;
}

export interface AnthropicMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AnthropicResponse {
  content: string;
  toolCalls: ToolCall[];
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
}