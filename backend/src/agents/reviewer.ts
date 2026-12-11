// Reviewer agent - reviews code and finds issues
import { BaseAgent } from './base.js';
import type { AgentContext, AgentResult, OrchestratorState } from '../orchestrator/types.js';
import { AgentRole } from '@shared/types';
import type { ReviewIssue } from '@shared/types';
import { sseBroadcaster } from '../services/sse.js';
import { prisma } from '../db/index.js';
import { workspaceService } from '../workspace/index.js';

export class ReviewerAgent extends BaseAgent {
  constructor(runId: string, context: AgentContext, state: OrchestratorState) {
    super(AgentRole.REVIEWER, runId, context, state);
  }

  protected getSystemPrompt(): string {
    return `You are the Reviewer. Your job is to:
1. Inspect the workspace files and static checker results for TypeScript/ESLint/import/syntax/runtime errors
2. Review code quality, security, and completeness against the plan
3. Produce a JSON array of ReviewIssue objects:
   [{"file": "path", "line": 1, "problem": "...", "suggestedFix": "...", "severity": "error" | "warning" | "info"}]
4. Use severity "error" ONLY for real bugs, missing files/imports, syntax/type errors, or broken functionality that MUST be fixed before shipping.
5. If there are no blocking errors, return [] (or only "warning"/"info" items) to approve the build.

Output ONLY a valid JSON array (no markdown or prose).`;
  }

  async run(): Promise<AgentResult> {
    await this.emitStarted();
    const nextRound = this.state.reviewRounds + 1;
    sseBroadcaster.emitReviewStarted(this.runId, nextRound);

    // Run the code checker
    const checkerResult = await this.callTool('run_checker', { path: '.', language: 'typescript' });

    const issues: ReviewIssue[] = [];

    // Add TypeScript/ESLint errors as issues
    for (const error of checkerResult.errors) {
      issues.push({
        file: error.file,
        line: error.line,
        problem: error.message,
        suggestedFix: `Fix ${error.rule}: ${error.message}`,
        severity: 'error',
      });
    }

    for (const warning of checkerResult.warnings) {
      issues.push({
        file: warning.file,
        line: warning.line,
        problem: warning.message,
        suggestedFix: `Address ${warning.rule}: ${warning.message}`,
        severity: 'warning',
      });
    }

    // Perform LLM code review on workspace files
    const manualIssues = await this.performManualReview(nextRound, checkerResult);
    issues.push(...manualIssues);

    // Emit review completed event
    sseBroadcaster.emitReviewCompleted(this.runId, issues.length);

    if (issues.length > 0) {
      sseBroadcaster.emitReviewIssuesFound(this.runId, issues);
    }

    const errorCount = issues.filter(i => i.severity === 'error').length;
    const warningCount = issues.filter(i => i.severity === 'warning').length;
    const hasErrors = errorCount > 0;
    const nextAgent = hasErrors ? AgentRole.DEVELOPER : AgentRole.ORCHESTRATOR;

    // Create agent message
    const message = {
      id: `msg-${Date.now()}`,
      runId: this.runId,
      agent: AgentRole.REVIEWER,
      content: hasErrors
        ? `Review round ${nextRound}: found ${errorCount} error(s), ${warningCount} warning(s). Sending back to Developer.`
        : `Review round ${nextRound} approved: 0 errors, ${warningCount} warning(s).`,
      turn: this.context.currentTurn,
      createdAt: new Date().toISOString(),
    };

    // Update run status
    if (hasErrors) {
      await prisma.run.update({
        where: { id: this.runId },
        data: { status: 'FIXING' },
      });
      sseBroadcaster.emitFixStarted(this.runId, issues);
    } else {
      await prisma.run.update({
        where: { id: this.runId },
        data: { status: 'REVIEWING' },
      });
    }

    await this.emitCompleted({ issues, hasErrors });

    // Create audit log
    await this.createAuditLog('CHECKER_RAN', hasErrors ? 'HIGH' : 'LOW', {
      round: nextRound,
      errors: errorCount,
      warnings: warningCount,
      info: issues.filter(i => i.severity === 'info').length,
    });

    return {
      success: true,
      output: { issues, hasErrors },
      messages: [message as any],
      toolLogs: this.toolLogs,
      auditLogs: [],
      nextAgent,
      reviewIssues: issues,
      tokenUsage: this.getTokenUsage(),
    };
  }

  private async performManualReview(round: number, checkerResult: any): Promise<ReviewIssue[]> {
    const filePaths = await this.getWorkspaceFiles();
    if (filePaths.length === 0) {
      return [{
        file: '.',
        line: 1,
        problem: 'Workspace has no generated files',
        suggestedFix: 'Developer must write project files using write_file',
        severity: 'error',
      }];
    }

    const fileContents: string[] = [];
    let totalChars = 0;
    const MAX_CHARS = 60000;

    for (const fp of filePaths) {
      const file = await workspaceService.readFile(this.runId, fp);
      if (!file) continue;
      const chunk = `=== FILE: ${fp} ===\n${file.content}\n`;
      if (totalChars + chunk.length > MAX_CHARS) {
        fileContents.push(`=== FILE: ${fp} ===\n(truncated due to size limit)\n`);
        continue;
      }
      fileContents.push(chunk);
      totalChars += chunk.length;
    }

    const previousOpenIssues = this.state.reviewIssues.filter(i => !i.fixed);
    const prevIssuesText = previousOpenIssues.length > 0
      ? `\nPreviously reported unresolved issues (check if Developer fixed them):\n${previousOpenIssues
          .map((i, idx) => `${idx + 1}. [Round ${i.round}][${i.severity}] ${i.file}:${i.line} - ${i.problem}`)
          .join('\n')}\n`
      : '';

    const messages = this.buildMessages(`
Review Round ${round} for idea: "${this.context.idea}"
${prevIssuesText}
Static checker result:
${JSON.stringify(checkerResult, null, 2)}

Workspace files (${filePaths.length}):
${fileContents.join('\n')}

Inspect every file carefully for:
1. Missing imports, missing files referenced by imports (e.g., CSS/components/types), or syntax errors
2. Invalid package.json scripts/dependencies or broken tsconfig/vite config
3. Missing core requirements from the user idea ("${this.context.idea}")
4. Security bugs (path traversal, XSS, etc.)

Return ONLY a JSON array of ReviewIssue objects:
[{"file": "...", "line": 1, "problem": "...", "suggestedFix": "...", "severity": "error" | "warning" | "info"}]
Return [] if everything looks good and builds cleanly.`);

    try {
      return await this.callLLMWithCorrectiveRetry(messages, {
        validate: (response) => {
          const parsed = JSON.parse(this.extractJson(response.content));
          if (!Array.isArray(parsed)) {
            throw new Error('Expected a JSON array of ReviewIssue objects');
          }
          return parsed
            .filter((item: any) => item && typeof item.problem === 'string')
            .map((item: any) => ({
              file: String(item.file || '.'),
              line: Number(item.line) || 1,
              problem: String(item.problem),
              suggestedFix: String(item.suggestedFix || 'Fix this issue'),
              severity: (item.severity === 'error' || item.severity === 'warning' || item.severity === 'info')
                ? item.severity
                : 'warning',
            }));
        },
      });
    } catch (err: any) {
      console.warn('[REVIEWER] Review JSON parsing failed after retries, falling back to static checker issues:', err.message);
      return [];
    }
  }

  private async getWorkspaceFiles(): Promise<string[]> {
    const tree = await workspaceService.getFileTree(this.runId);
    if (!tree) return [];
    return this.flattenTree(tree).filter(f => f.type === 'file').map(f => f.path);
  }

  private flattenTree(tree: any): any[] {
    const result = [tree];
    if (tree.children) {
      for (const child of tree.children) {
        result.push(...this.flattenTree(child));
      }
    }
    return result;
  }
}