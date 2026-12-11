// Orchestrator-specific types
import type { Run, PlanOutput, ArchitectOutput, AgentMessage, ToolLog, AuditLog, SSEEvent, SSEEventType } from '@shared/types';
import { RunStatus, AgentRole, AgentStatus, RiskLevel } from '@shared/types';

// Re-export for convenience
export type { PlanOutput, ArchitectOutput, Run } from '@shared/types';

// Prisma Run type (with JSON string fields)
export interface PrismaRun {
  id: string;
  userId: string;
  idea: string;
  status: string;
  currentTurn: number;
  reviewRounds: number;
  pmPlan: string | null;
  architectDesign: string | null;
  workspacePath: string | null;
  finalZipPath: string | null;
  summary: string | null;
  createdAt: Date;
  updatedAt: Date;
  messages: any[];
  toolLogs: any[];
  auditLogs: any[];
}

export interface TurnToolSummary {
  toolName: string;
  target?: string;
  success: boolean;
  durationMs: number;
}

export interface TurnRecord {
  turnNumber: number;
  agent: AgentRole;
  model: string;
  status: 'started' | 'completed' | 'failed';
  toolCalls: number;
  tools: TurnToolSummary[];
  tokensUsed: { input: number; output: number };
  costUsd: number;
  durationMs: number;
  reviewRound?: number;
  error?: string;
}

export interface ReviewIssueRecord {
  round: number;
  file: string;
  line: number;
  problem: string;
  suggestedFix: string;
  severity: 'error' | 'warning' | 'info';
  fixed: boolean;
  fixedInRound?: number;
}

export interface OrchestratorState {
  run: Run;
  currentTurn: number;
  maxTurns: number;
  reviewRounds: number;
  maxReviewRounds: number;
  currentAgent: AgentRole | null;
  agentStatuses: Record<AgentRole, AgentStatus>;
  pmPlan: PlanOutput | null;
  architectDesign: ArchitectOutput | null;
  pendingApproval: boolean;
  stopped: boolean;
  reviewApproved: boolean;
  needsFixes: boolean;
  tokensUsed: { input: number; output: number };
  turnHistory: TurnRecord[];
  reviewIssues: ReviewIssueRecord[];
  reviewEndReason?: string;
}

export interface AgentContext {
  runId: string;
  idea: string;
  pmPlan?: PlanOutput;
  architectDesign?: ArchitectOutput;
  currentTurn: number;
  reviewRound: number;
  previousMessages: AgentMessage[];
  previousToolLogs: ToolLog[];
}

export interface AgentResult {
  success: boolean;
  output?: any;
  messages: AgentMessage[];
  toolLogs: ToolLog[];
  auditLogs: AuditLog[];
  nextAgent?: AgentRole;
  shouldStop?: boolean;
  stopReason?: string;
  reviewIssues?: import('@shared/types').ReviewIssue[];
  tokenUsage?: { input: number; output: number };
  error?: string;
}

export interface OrchestratorConfig {
  maxTurns: number;
  maxReviewRounds: number;
  maxRetriesPerAgent: number;
  maxTokensPerRun: number;
  maxCostPerRunUsd: number;
}

export const DEFAULT_ORCHESTRATOR_CONFIG: OrchestratorConfig = {
  maxTurns: 15,
  maxReviewRounds: 3,
  maxRetriesPerAgent: 2,
  maxTokensPerRun: 100000,
  maxCostPerRunUsd: 5.0,
};

export const AGENT_ORDER: AgentRole[] = [
  AgentRole.PRODUCT_MANAGER,
  AgentRole.ARCHITECT,
  AgentRole.DEVELOPER,
  AgentRole.REVIEWER,
];

export const AGENT_SYSTEM_PROMPTS: Record<AgentRole, string> = {
  [AgentRole.ORCHESTRATOR]: `You are the Orchestrator, the team lead coordinating the AI software team. Your job is to:
1. Delegate work to specialist agents in the correct order
2. Track progress and ensure quality
3. Make high-level decisions when agents disagree
4. Keep the project on track within turn and review limits

You do NOT write code directly. You coordinate.`,

  [AgentRole.PRODUCT_MANAGER]: `You are the Product Manager. Your job is to:
1. Analyze the user's idea and clarify requirements
2. Create a detailed PlanOutput with:
   - Requirements (id, description, priority: HIGH/MEDIUM/LOW)
   - Features (id, name, description, linked requirement ids)
   - Tasks (id, title, description, featureId, type: FRONTEND/BACKEND/DATABASE/API/CONFIG, estimatedHours)
3. Ask clarifying questions if the idea is vague
4. Be thorough but concise

Output ONLY valid JSON matching the PlanOutput type.`,

  [AgentRole.ARCHITECT]: `You are the Architect. Your job is to:
1. Take the PM's plan and design the technical architecture
2. Create an ArchitectOutput with:
   - Tech stack (frontend, backend, database, auth, styling, build tool)
   - Folder structure (nested FolderNode tree)
   - Data model (entities with fields, relationships)
   - API design (endpoints with method, path, description, auth)
   - Dependencies (name, version, dev, reason)
2. Choose modern, appropriate technologies (React, TypeScript, Vite, Tailwind, Express, Prisma, SQLite)
3. Design for maintainability and scalability

Output ONLY valid JSON matching the ArchitectOutput type.`,

  [AgentRole.DEVELOPER]: `You are the Developer. Your job is to:
1. Implement the Architect's design by writing actual code files
2. Use the write_file tool to create each file
3. Follow the folder structure, data model, and API design exactly
4. Write clean, typed, production-ready code
5. Implement all features and tasks from the plan
6. Use modern patterns: React hooks, TypeScript, async/await, proper error handling

Write files one at a time using the write_file tool. Do NOT output JSON - use the tool.`,

  [AgentRole.REVIEWER]: `You are the Reviewer. Your job is to:
1. Run the run_checker tool on the workspace to find TypeScript/ESLint errors
2. Review code quality, security, and best practices
3. Produce ReviewIssue[] with:
   - file, line, problem, suggestedFix, severity (error/warning/info)
4. If critical errors found, trigger a fix round
5. If only minor issues, approve with notes
6. Be thorough but fair - focus on correctness and maintainability

Output ReviewIssue[] as JSON when done reviewing.`,
};

export function createInitialState(run: PrismaRun, config: OrchestratorConfig = DEFAULT_ORCHESTRATOR_CONFIG): OrchestratorState {
  return {
    run: run as any,
    currentTurn: 0,
    maxTurns: config.maxTurns,
    reviewRounds: 0,
    maxReviewRounds: config.maxReviewRounds,
    currentAgent: null,
    agentStatuses: {
      [AgentRole.ORCHESTRATOR]: AgentStatus.PENDING,
      [AgentRole.PRODUCT_MANAGER]: AgentStatus.PENDING,
      [AgentRole.ARCHITECT]: AgentStatus.PENDING,
      [AgentRole.DEVELOPER]: AgentStatus.PENDING,
      [AgentRole.REVIEWER]: AgentStatus.PENDING,
    },
    pmPlan: run.pmPlan ? JSON.parse(run.pmPlan) as PlanOutput : null,
    architectDesign: run.architectDesign ? JSON.parse(run.architectDesign) as ArchitectOutput : null,
    pendingApproval: false,
    stopped: false,
    reviewApproved: false,
    needsFixes: false,
    tokensUsed: { input: 0, output: 0 },
    turnHistory: [],
    reviewIssues: [],
  };
}

export function getNextAgent(state: OrchestratorState): AgentRole | null {
  const { agentStatuses, reviewRounds, maxReviewRounds, pmPlan, architectDesign } = state;

  // If waiting for approval after PM
  if (state.pendingApproval) {
    return null;
  }

  // If no plan yet, start with PM
  if (!pmPlan) {
    return AgentRole.PRODUCT_MANAGER;
  }

  // If plan approved but no architect design, run Architect
  if (pmPlan && !architectDesign) {
    return AgentRole.ARCHITECT;
  }

  // If Reviewer approved, we are done
  if (state.reviewApproved) {
    return null;
  }

  // Developer phase (initial build or fix round)
  if (
    agentStatuses[AgentRole.DEVELOPER] === AgentStatus.PENDING ||
    agentStatuses[AgentRole.DEVELOPER] === AgentStatus.RUNNING
  ) {
    return AgentRole.DEVELOPER;
  }

  // Reviewer phase: runs after Developer finishes (first round or after a fix round)
  if (
    agentStatuses[AgentRole.DEVELOPER] === AgentStatus.DONE &&
    reviewRounds < maxReviewRounds &&
    (reviewRounds === 0 || state.needsFixes)
  ) {
    return AgentRole.REVIEWER;
  }

  return null;
}

export function shouldContinue(state: OrchestratorState): { continue: boolean; reason?: string } {
  if (state.stopped) {
    return { continue: false, reason: 'Run stopped by user' };
  }

  if (state.reviewApproved) {
    return { continue: false, reason: `Reviewer approved in round ${state.reviewRounds}/${state.maxReviewRounds}` };
  }

  if (state.currentTurn >= state.maxTurns) {
    return { continue: false, reason: `Max turns (${state.maxTurns}) reached` };
  }

  if (state.reviewRounds >= state.maxReviewRounds && state.agentStatuses[AgentRole.REVIEWER] === AgentStatus.DONE) {
    return { continue: false, reason: `Max review rounds (${state.maxReviewRounds}) reached` };
  }

  const nextAgent = getNextAgent(state);
  if (!nextAgent) {
    return { continue: false, reason: 'All agents completed' };
  }

  return { continue: true };
}