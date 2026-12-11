// Main orchestrator - coordinates the agent pipeline
import { prisma } from '../db/index.js';
import { config, getActiveProvider, getModelForAgent, getTurnDelayMs } from '../config/index.js';
import { sseBroadcaster } from '../services/sse.js';
import { calculateCostUsd, isMockMode, warnIfMockMode } from '../services/anthropic.js';
import { ProductManagerAgent } from '../agents/productManager.js';
import { ArchitectAgent } from '../agents/architect.js';
import { DeveloperAgent } from '../agents/developer.js';
import { ReviewerAgent } from '../agents/reviewer.js';
import type { OrchestratorState, AgentContext, OrchestratorConfig, AgentResult, PrismaRun, PlanOutput, ArchitectOutput, TurnRecord } from './types.js';
import { createInitialState, getNextAgent, shouldContinue, DEFAULT_ORCHESTRATOR_CONFIG } from './types.js';
import { RunStatus, AgentRole, AgentStatus, SSEEventType, RiskLevel } from '@shared/types';

export class Orchestrator {
  private state: OrchestratorState;
  private runId: string;
  private orchestratorConfig: Partial<OrchestratorConfig>;

  constructor(runId: string, orchestratorConfig: Partial<OrchestratorConfig> = {}) {
    this.runId = runId;
    this.orchestratorConfig = orchestratorConfig;
    this.state = null as any; // Will be initialized in start()
  }

  async start(): Promise<void> {
    // Load run from database
    const run = await prisma.run.findUnique({
      where: { id: this.runId },
      include: {
        messages: { orderBy: { turn: 'asc' } },
        toolLogs: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!run) {
      throw new Error(`Run not found: ${this.runId}`);
    }

    // Warn loudly if mock mode is active
    warnIfMockMode();

    // Initialize state - createInitialState already parses JSON strings
    const envConfig: OrchestratorConfig = {
      maxTurns: config.MAX_TURNS_PER_RUN,
      maxReviewRounds: config.MAX_REVIEW_ROUNDS,
      maxRetriesPerAgent: config.MAX_RETRIES_PER_AGENT,
      maxTokensPerRun: config.MAX_TOKENS_PER_RUN,
      maxCostPerRunUsd: config.MAX_COST_PER_RUN_USD,
    };
    const mergedConfig = { ...DEFAULT_ORCHESTRATOR_CONFIG, ...envConfig, ...this.orchestratorConfig } as OrchestratorConfig;
    const runForState = {
      ...run,
      status: run.status as RunStatus,
    };
    this.state = createInitialState(runForState as any, mergedConfig);

    // Emit run started
    sseBroadcaster.emit(this.runId, SSEEventType.RUN_STARTED, { runId: this.runId });

    // Run the orchestration loop
    await this.runLoop();
  }

  private async runLoop(): Promise<void> {
    while (true) {
      // Check if should continue
      const { continue: shouldContinueLoop, reason } = shouldContinue(this.state);
      if (!shouldContinueLoop) {
        await this.finishRun(reason || 'Completed');
        return;
      }

      // Get next agent
      const nextAgentRole = getNextAgent(this.state);
      if (!nextAgentRole) {
        await this.finishRun('No next agent available');
        return;
      }

      // One turn = one agent invocation
      this.state.currentAgent = nextAgentRole;
      this.state.currentTurn++;
      this.state.agentStatuses[nextAgentRole] = AgentStatus.RUNNING;

      const agentModel = getModelForAgent(nextAgentRole);
      console.log(`\n[TURN ${this.state.currentTurn}/${this.state.maxTurns}] Invoking ${nextAgentRole} (${agentModel}, reviewRounds=${this.state.reviewRounds}/${this.state.maxReviewRounds})`);

      const turnStartTime = Date.now();
      const turnRecord: TurnRecord = {
        turnNumber: this.state.currentTurn,
        agent: nextAgentRole,
        model: agentModel,
        status: 'started',
        toolCalls: 0,
        tools: [],
        tokensUsed: { input: 0, output: 0 },
        costUsd: 0,
        durationMs: 0,
        reviewRound: nextAgentRole === AgentRole.REVIEWER ? this.state.reviewRounds + 1 : (this.state.reviewRounds || undefined),
      };

      // Update run in database
      await prisma.run.update({
        where: { id: this.runId },
        data: {
          currentTurn: this.state.currentTurn,
          status: this.getRunStatusForAgent(nextAgentRole),
        },
      });

      // Build context for agent
      const context = await this.buildContext(nextAgentRole);

      // Run the agent
      const result = await this.runAgent(nextAgentRole, context);

      const turnDuration = Date.now() - turnStartTime;
      turnRecord.durationMs = turnDuration;

      // Record token usage and cost for this turn
      if (result.tokenUsage) {
        const inputTokens = result.tokenUsage.input || 0;
        const outputTokens = result.tokenUsage.output || 0;
        this.state.tokensUsed.input += inputTokens;
        this.state.tokensUsed.output += outputTokens;
        turnRecord.tokensUsed = { input: inputTokens, output: outputTokens };
        turnRecord.costUsd = calculateCostUsd(inputTokens, outputTokens, turnRecord.model);
      }

      // Record tool calls made during this turn
      const toolLogs = result.toolLogs || [];
      turnRecord.toolCalls = toolLogs.length;
      turnRecord.tools = toolLogs.map((t: any) => ({
        toolName: t.toolName,
        target: t.input?.path || t.input?.query,
        success: t.success,
        durationMs: t.durationMs || 0,
      }));

      // Update state based on result
      if (result.success) {
        turnRecord.status = 'completed';

        // Stay RUNNING if the same agent requested another turn (e.g., Developer writing more files)
        if (result.nextAgent === nextAgentRole) {
          this.state.agentStatuses[nextAgentRole] = AgentStatus.RUNNING;
        } else {
          this.state.agentStatuses[nextAgentRole] = AgentStatus.DONE;
        }

        // Update plan/design in state from agent output
        if (nextAgentRole === AgentRole.PRODUCT_MANAGER && result.output) {
          this.state.pmPlan = result.output as PlanOutput;
        }
        if (nextAgentRole === AgentRole.ARCHITECT && result.output) {
          this.state.architectDesign = result.output as ArchitectOutput;
        }

        // Update review rounds if reviewer just completed
        if (nextAgentRole === AgentRole.REVIEWER) {
          this.state.reviewRounds++;
          turnRecord.reviewRound = this.state.reviewRounds;
          await prisma.run.update({
            where: { id: this.runId },
            data: { reviewRounds: this.state.reviewRounds },
          });

          const currentIssues = result.reviewIssues || [];
          const hasErrors = currentIssues.some(i => i.severity === 'error');

          // Mark previously open issues as fixed if they are no longer reported in this round
          if (this.state.reviewRounds > 1) {
            for (const prevIssue of this.state.reviewIssues) {
              if (!prevIssue.fixed && prevIssue.round < this.state.reviewRounds) {
                const stillPresent = currentIssues.some(
                  curr =>
                    curr.file === prevIssue.file &&
                    curr.problem.trim().toLowerCase() === prevIssue.problem.trim().toLowerCase()
                );
                if (!stillPresent && (!hasErrors || prevIssue.severity === 'error')) {
                  prevIssue.fixed = true;
                  prevIssue.fixedInRound = this.state.reviewRounds;
                }
              }
            }
          }

          // Record review issues raised in this round
          for (const issue of currentIssues) {
            this.state.reviewIssues.push({
              round: this.state.reviewRounds,
              file: issue.file,
              line: issue.line,
              problem: issue.problem,
              suggestedFix: issue.suggestedFix,
              severity: issue.severity,
              fixed: false,
            });
          }

          if (!hasErrors) {
            this.state.reviewApproved = true;
            this.state.needsFixes = false;
          } else {
            this.state.reviewApproved = false;
            this.state.needsFixes = true;
            // Allow Developer to run a fix pass if we haven't hit the review cap yet
            if (this.state.reviewRounds < this.state.maxReviewRounds) {
              this.state.agentStatuses[AgentRole.DEVELOPER] = AgentStatus.PENDING;
              this.state.agentStatuses[AgentRole.REVIEWER] = AgentStatus.PENDING;
            }
          }
        }
      } else {
        turnRecord.status = 'failed';
        turnRecord.error = result.error || 'Unknown error';
        this.state.agentStatuses[nextAgentRole] = AgentStatus.FAILED;
        this.state.turnHistory.push(turnRecord);
        await this.finishRun(`Agent ${nextAgentRole} failed: ${turnRecord.error}`);
        return;
      }

      this.state.turnHistory.push(turnRecord);
      console.log(
        `[TURN ${turnRecord.turnNumber} DONE] ${turnRecord.agent} | ${turnRecord.durationMs}ms | ` +
        `tools=${turnRecord.toolCalls} | tokens=${turnRecord.tokensUsed.input}in/${turnRecord.tokensUsed.output}out | ` +
        `cost=$${turnRecord.costUsd.toFixed(4)}`
      );

      // Configurable delay between agent turns to stay under free-tier per-minute limits
      const turnDelayMs = getTurnDelayMs(isMockMode());
      if (turnDelayMs > 0) {
        await new Promise(r => setTimeout(r, turnDelayMs));
      }
    }
  }

  private async buildContext(agentRole: AgentRole): Promise<AgentContext> {
    const run = await prisma.run.findUnique({
      where: { id: this.runId },
      include: {
        messages: { orderBy: { turn: 'asc' } },
        toolLogs: { orderBy: { createdAt: 'asc' } },
      },
    });

    return {
      runId: this.runId,
      idea: run!.idea,
      pmPlan: this.state.pmPlan ?? undefined,
      architectDesign: this.state.architectDesign ?? undefined,
      currentTurn: this.state.currentTurn,
      reviewRound: this.state.reviewRounds,
      previousMessages: run!.messages as any,
      previousToolLogs: run!.toolLogs as any,
    };
  }

  private async runAgent(role: AgentRole, context: AgentContext): Promise<AgentResult> {
    let agent: any;

    switch (role) {
      case AgentRole.PRODUCT_MANAGER:
        agent = new ProductManagerAgent(this.runId, context, this.state);
        break;
      case AgentRole.ARCHITECT:
        agent = new ArchitectAgent(this.runId, context, this.state);
        break;
      case AgentRole.DEVELOPER:
        agent = new DeveloperAgent(this.runId, context, this.state);
        break;
      case AgentRole.REVIEWER:
        agent = new ReviewerAgent(this.runId, context, this.state);
        break;
      default:
        throw new Error(`Unknown agent role: ${role}`);
    }

    try {
      const result = await agent.run();

      // Persist agent messages (tool logs are already persisted by BaseAgent.callTool)
      if (result.messages.length > 0) {
        await prisma.agentMessage.createMany({
          data: result.messages.map((m: any) => ({
            runId: this.runId,
            agent: m.agent,
            content: m.content,
            turn: m.turn,
          })),
        });
      }

      return result;
    } catch (error: any) {
      // Log failure
      await prisma.agentMessage.create({
        data: {
          runId: this.runId,
          agent: role,
          content: `Error: ${error.message}`,
          turn: this.state.currentTurn,
        },
      });

      return {
        success: false,
        output: null,
        messages: [],
        toolLogs: [],
        auditLogs: [],
        error: error.message,
      };
    }
  }

  private getRunStatusForAgent(agent: AgentRole): RunStatus {
    const map: Record<AgentRole, RunStatus> = {
      [AgentRole.PRODUCT_MANAGER]: RunStatus.PLANNING,
      [AgentRole.ARCHITECT]: RunStatus.ARCHITECTING,
      [AgentRole.DEVELOPER]: RunStatus.DEVELOPING,
      [AgentRole.REVIEWER]: RunStatus.REVIEWING,
      [AgentRole.ORCHESTRATOR]: RunStatus.PLANNING,
    };
    return map[agent] || RunStatus.PLANNING;
  }

  private async finishRun(reason: string): Promise<void> {
    console.log('\n[ORCH] finishRun:', reason);
    const run = await prisma.run.findUnique({ where: { id: this.runId } });

    if (run?.status === 'FAILED' || run?.status === 'STOPPED') {
      return; // Already finished
    }

    const isError = reason.includes('failed') || reason.includes('error') || reason.includes('Max turns');

    // Determine review end reason and unresolved issues
    const lastRoundIssues = this.state.reviewRounds > 0
      ? this.state.reviewIssues.filter(i => i.round === this.state.reviewRounds)
      : [];
    const unresolvedIssues = lastRoundIssues.filter(i => !i.fixed);
    const unresolvedErrors = unresolvedIssues.filter(i => i.severity === 'error');

    if (this.state.reviewRounds > 0) {
      if (this.state.reviewApproved) {
        const nonBlockingNotes = unresolvedIssues.length;
        this.state.reviewEndReason = nonBlockingNotes > 0
          ? `Approved by Reviewer in round ${this.state.reviewRounds}/${this.state.maxReviewRounds} (0 errors, ${nonBlockingNotes} non-blocking warning/info item(s)).`
          : `Approved by Reviewer in round ${this.state.reviewRounds}/${this.state.maxReviewRounds} (0 issues).`;
      } else if (this.state.reviewRounds >= this.state.maxReviewRounds) {
        this.state.reviewEndReason = `Hit ${this.state.maxReviewRounds}-round review cap (${this.state.reviewRounds}/${this.state.maxReviewRounds}). ${unresolvedErrors.length} unresolved error(s) remain.`;
      } else {
        this.state.reviewEndReason = `Review ended early (${reason}) with ${unresolvedIssues.length} unresolved issue(s).`;
      }
    }

    // Log detailed turn history (1 turn = 1 agent invocation)
    console.log('\n===== TURN BREAKDOWN (1 turn = 1 agent invocation) =====');
    console.log(`Recorded turns: ${this.state.currentTurn} | Turn history entries: ${this.state.turnHistory.length}`);
    for (const turn of this.state.turnHistory) {
      const totalTurnTokens = turn.tokensUsed.input + turn.tokensUsed.output;
      const toolDetail = turn.tools.length > 0
        ? ` -> tools: [${turn.tools.map(t => `${t.toolName}${t.target ? `(${t.target})` : ''}:${t.success ? 'ok' : 'err'}`).join(', ')}]`
        : '';
      console.log(
        `Turn ${turn.turnNumber}: ${turn.agent} [${turn.model}] - ${turn.status} ` +
        `(${turn.durationMs}ms, ${turn.toolCalls} tool(s), ` +
        `${turn.tokensUsed.input}in/${turn.tokensUsed.output}out = ${totalTurnTokens} tokens, ` +
        `$${turn.costUsd.toFixed(4)})` +
        `${turn.reviewRound ? ` [Review Round ${turn.reviewRound}]` : ''}` +
        toolDetail
      );
      if (turn.error) {
        console.log(`  Error: ${turn.error}`);
      }
    }
    console.log('========================================================\n');

    // Log review loop summary
    if (this.state.reviewRounds > 0) {
      console.log('===== REVIEW LOOP SUMMARY =====');
      console.log(`Total review rounds: ${this.state.reviewRounds}/${this.state.maxReviewRounds}`);
      console.log(`End reason: ${this.state.reviewEndReason}`);

      for (let round = 1; round <= this.state.reviewRounds; round++) {
        const roundIssues = this.state.reviewIssues.filter(i => i.round === round);
        console.log(`\nRound ${round}: ${roundIssues.length} issue(s)`);
        if (roundIssues.length === 0) {
          console.log('  (No issues raised)');
        } else {
          for (const issue of roundIssues) {
            console.log(`  [${issue.severity.toUpperCase()}] ${issue.file}:${issue.line}`);
            console.log(`    Problem: ${issue.problem}`);
            console.log(`    Fixed by Developer: ${issue.fixed ? `YES (verified in round ${issue.fixedInRound})` : 'NO'}`);
          }
        }
      }

      if (unresolvedIssues.length > 0) {
        console.log(`\nUNRESOLVED ISSUES (${unresolvedIssues.length}):`);
        for (const issue of unresolvedIssues) {
          console.log(`  - [${issue.severity.toUpperCase()}] ${issue.file}:${issue.line}: ${issue.problem}`);
        }
      }
      console.log('===============================\n');
    }

    // Log token usage and cost (sum per-turn costs so per-agent model pricing is respected)
    const totalTokens = this.state.tokensUsed.input + this.state.tokensUsed.output;
    const costUsd = this.state.turnHistory.reduce((sum, t) => sum + t.costUsd, 0);
    const activeProvider = getActiveProvider();
    console.log('===== TOKEN USAGE & COST =====');
    console.log(`Provider:      ${activeProvider}`);
    console.log(`Input tokens:  ${this.state.tokensUsed.input.toLocaleString()}`);
    console.log(`Output tokens: ${this.state.tokensUsed.output.toLocaleString()}`);
    console.log(`Total tokens:  ${totalTokens.toLocaleString()}`);
    console.log(`Estimated cost: $${costUsd.toFixed(4)}${activeProvider === 'gemini' ? ' (Gemini free tier)' : ''}`);
    console.log('==============================\n');

    const finalSummaryParts = [reason];
    if (this.state.reviewEndReason) {
      finalSummaryParts.push(this.state.reviewEndReason);
    }
    if (!this.state.reviewApproved && unresolvedIssues.length > 0) {
      finalSummaryParts.push(
        `Unresolved issues: ${unresolvedIssues.map(i => `[${i.severity}] ${i.file}:${i.line} ${i.problem}`).join('; ')}`
      );
    }
    const finalSummary = finalSummaryParts.join(' | ');

    const { workspaceService, createSimpleZip } = await import('../workspace/index.js');
    const workspacePath = workspaceService.getWorkspacePath(this.runId);

    await prisma.run.update({
      where: { id: this.runId },
      data: {
        status: isError ? RunStatus.FAILED : RunStatus.COMPLETED,
        summary: finalSummary,
        workspacePath,
      },
    });

    if (isError) {
      sseBroadcaster.emitRunFailed(this.runId, finalSummary);
    } else {
      // Create ZIP
      const zipPath = await createSimpleZip(this.runId);

      await prisma.run.update({
        where: { id: this.runId },
        data: { finalZipPath: zipPath },
      });

      sseBroadcaster.emitZipCreated(this.runId, zipPath);
      sseBroadcaster.emitRunCompleted(this.runId, finalSummary);
    }

    // Create final audit log
    await prisma.auditLog.create({
      data: {
        runId: this.runId,
        action: isError ? 'RUN_STOPPED' : 'ZIP_CREATED',
        riskLevel: isError ? RiskLevel.HIGH : RiskLevel.LOW,
        details: JSON.stringify({ reason: finalSummary }),
        approved: true,
        approvedBy: 'system',
      },
    });
  }

  /**
   * Stop the orchestrator
   */
  async stop(): Promise<void> {
    this.state.stopped = true;
    await prisma.run.update({
      where: { id: this.runId },
      data: { status: RunStatus.STOPPED },
    });
    sseBroadcaster.emitRunStopped(this.runId);
  }
}

/**
 * Start orchestrator for a run (entry point called from API)
 */
export async function startOrchestrator(runId: string): Promise<void> {
  const orchestrator = new Orchestrator(runId);
  await orchestrator.start();
}