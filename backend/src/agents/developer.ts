// Developer agent - writes code files
import { BaseAgent } from './base.js';
import type { AgentContext, AgentResult, OrchestratorState } from '../orchestrator/types.js';
import { AgentRole, AgentStatus, SSEEventType } from '@shared/types';
import type { ArchitectOutput, PlanOutput, Task } from '@shared/types';
import { sseBroadcaster } from '../services/sse.js';
import { prisma } from '../db/index.js';
import { workspaceService } from '../workspace/index.js';

export class DeveloperAgent extends BaseAgent {
  private tasksCompleted = 0;
  private tasksTotal = 0;

  constructor(runId: string, context: AgentContext, state: OrchestratorState) {
    super(AgentRole.DEVELOPER, runId, context, state);
  }

  protected getSystemPrompt(): string {
    return `You are the Developer. Your job is to:
1. Implement the Architect's design by writing actual code files
2. Use the write_file tool to create each file
3. Follow the folder structure, data model, and API design exactly
4. Write clean, typed, production-ready code
5. Implement all features and tasks from the plan
6. Use modern patterns: React hooks, TypeScript, async/await, proper error handling

You may make multiple write_file tool calls in a single turn to create several files at once.
NEVER recreate files that already exist in the workspace unless you are fixing a review issue.
Do NOT output JSON - use the write_file tool.`;
  }

  async run(): Promise<AgentResult> {
    await this.emitStarted();

    if (!this.context.architectDesign || !this.context.pmPlan) {
      throw new Error('Missing architect design or PM plan for Developer');
    }

    const existingFiles = await this.getWorkspaceFiles();
    const openIssues = this.state.reviewIssues.filter(i => !i.fixed);
    const isFixRound = this.context.reviewRound > 0 && openIssues.length > 0;

    const fixSection = isFixRound
      ? `\nURGENT - Review Round ${this.context.reviewRound} Issues To Fix:\n${openIssues
          .map((issue, idx) => `${idx + 1}. [${issue.severity.toUpperCase()}] ${issue.file}:${issue.line} - ${issue.problem}\n   Suggested fix: ${issue.suggestedFix}`)
          .join('\n')}\n\nRead/fix the affected files using write_file.`
      : '';

    const existingSet = new Set(existingFiles.map(f => f.replace(/\\/g, '/')));
    const plannedFiles = this.extractPlannedFiles(this.context.architectDesign.folderStructure?.root);
    const missingPlannedFiles = plannedFiles.filter(f => !existingSet.has(f));

    const nextFilesHint = !isFixRound && missingPlannedFiles.length > 0
      ? `\nRemaining files to create (${missingPlannedFiles.length}):\n${missingPlannedFiles.slice(0, 15).map(f => `- ${f}`).join('\n')}\n`
      : '';

    const messages = this.buildMessages(`
User Idea: "${this.context.idea}"

Architect Design:
${JSON.stringify(this.context.architectDesign, null, 2)}

PM Plan (Tasks):
${JSON.stringify(this.context.pmPlan.tasks, null, 2)}

Current turn: ${this.context.currentTurn}
Files ALREADY created in workspace (${existingFiles.length}) — DO NOT recreate these:
${existingFiles.length > 0 ? existingFiles.map(f => `- ${f}`).join('\n') : '(none yet)'}
${nextFilesHint}${fixSection}

Your task: ${isFixRound ? 'Fix all the review issues listed above using write_file.' : 'Create the NEXT missing files needed for a complete, working, buildable Vite + React + TypeScript todo app with categories and due dates (including package.json, tsconfig.json, index.html, src/main.tsx, src/App.tsx, components, etc.).'}
Call write_file for multiple missing files in this turn (e.g. 4-8 files at once). Do NOT overwrite files that are already listed above unless fixing a review issue.
When ALL necessary files have been written (or all review issues have been fixed), respond with "DEVELOPMENT_COMPLETE" and do NOT call write_file.`);

    try {
      const response = await this.callLLMWithCorrectiveRetry(messages, {
        toolNames: ['write_file'],
        validate: (res) => {
          // If no files exist in workspace yet and model returned text instead of calling write_file, trigger corrective retry
          if (res.toolCalls.length === 0 && existingFiles.length === 0) {
            throw new Error('No write_file tool calls were made and workspace is still empty. Call write_file to create files.');
          }
          // Prevent Gemini from looping by rewriting the exact same already-existing file when not in a fix round
          if (!isFixRound && res.toolCalls.length > 0) {
            const allAlreadyExist = res.toolCalls.every((tc) => {
              const p = String((tc.input as any)?.path || '').replace(/\\/g, '/').replace(/^\.\//, '');
              return existingSet.has(p);
            });
            if (allAlreadyExist) {
              const repeated = res.toolCalls.map((tc) => (tc.input as any)?.path).join(', ');
              throw new Error(
                `All requested file(s) already exist (${repeated}). Do NOT recreate existing files. ` +
                (missingPlannedFiles.length > 0
                  ? `Create the remaining files instead (e.g. ${missingPlannedFiles.slice(0, 5).join(', ')}), or respond with DEVELOPMENT_COMPLETE if done.`
                  : 'Create any remaining source files (e.g. src/App.tsx, src/main.tsx, index.html) or respond with DEVELOPMENT_COMPLETE if done.')
              );
            }
          }
          return res;
        },
      });

      // Check if the LLM made tool calls
      if (response.toolCalls.length > 0) {
        const agentMessages: any[] = [];

        for (const toolCall of response.toolCalls) {
          if (toolCall.name === 'write_file') {
            await this.callTool('write_file', toolCall.input);

            agentMessages.push({
              id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              runId: this.runId,
              agent: AgentRole.DEVELOPER,
              content: `${isFixRound ? 'Updated' : 'Created'} file: ${toolCall.input.path}`,
              turn: this.context.currentTurn,
              createdAt: new Date().toISOString(),
            });
          }
        }

        await this.emitCompleted({ filesWritten: agentMessages.length });

        return {
          success: true,
          output: { filesWritten: agentMessages.length },
          messages: agentMessages,
          toolLogs: this.toolLogs,
          auditLogs: [],
          nextAgent: isFixRound ? AgentRole.REVIEWER : AgentRole.DEVELOPER,
          tokenUsage: this.getTokenUsage(),
        };
      }

      // If no tool call, check if files exist in workspace
      const files = await this.getWorkspaceFiles();

      if (files.length > 0) {
        await this.emitCompleted({ filesWritten: files.length });
        return {
          success: true,
          output: { filesWritten: files.length },
          messages: [{
            id: `msg-${Date.now()}`,
            runId: this.runId,
            agent: AgentRole.DEVELOPER,
            content: `${isFixRound ? 'Fix round' : 'Development'} complete. Total workspace files: ${files.length}.`,
            turn: this.context.currentTurn,
            createdAt: new Date().toISOString(),
          } as any],
          toolLogs: this.toolLogs,
          auditLogs: [],
          nextAgent: AgentRole.REVIEWER,
          tokenUsage: this.getTokenUsage(),
        };
      }

      // No files written yet, continue developing
      return {
        success: true,
        output: { continue: true },
        messages: [],
        toolLogs: this.toolLogs,
        auditLogs: [],
        nextAgent: AgentRole.DEVELOPER,
        tokenUsage: this.getTokenUsage(),
      };
    } catch (error: any) {
      await this.emitFailed(error.message);
      throw error;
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

  private extractPlannedFiles(node: any, prefix = ''): string[] {
    if (!node) return [];
    const results: string[] = [];
    if (node.children && Array.isArray(node.children)) {
      for (const child of node.children) {
        const childPath = prefix ? `${prefix}/${child.name}` : child.name;
        if (child.type === 'file') {
          results.push(childPath);
        } else if (child.type === 'folder') {
          results.push(...this.extractPlannedFiles(child, childPath));
        }
      }
    }
    return results;
  }

  private getExpectedFiles(): string[] {
    // Core files that should always exist
    return [
      'package.json',
      'tsconfig.json',
      'vite.config.ts',
      'tailwind.config.js',
      'postcss.config.js',
      'index.html',
      'src/main.tsx',
      'src/App.tsx',
      'src/index.css',
      'src/styles/design-tokens.css',
      'backend/package.json',
      'backend/tsconfig.json',
      'backend/src/index.ts',
    ];
  }
}