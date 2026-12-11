// Base agent class for all agents
import { callLLMWithProvider, TokenTracker } from '../services/anthropic.js';
import { MalformedToolCallError, type LLMChatResponse } from '../services/llm/index.js';
import { getModelForAgent } from '../config/index.js';
import { getToolExecutor, getAllTools, type Tool } from '../tools/index.js';
import { sseBroadcaster } from '../services/sse.js';
import { prisma } from '../db/index.js';
import type {
  AgentRole,
  AgentStatus,
  AgentMessage,
  ToolLog,
  AuditLog,
  RunStatus,
  PlanOutput,
  ArchitectOutput,
  ReviewIssue,
  ToolCall,
  AnthropicMessage,
} from '@shared/types';
import { SSEEventType } from '@shared/types';
import type { AgentContext, AgentResult, OrchestratorState } from '../orchestrator/types.js';

export abstract class BaseAgent {
  protected role: AgentRole;
  protected runId: string;
  protected context: AgentContext;
  protected state: OrchestratorState;
  protected tokenTracker: TokenTracker;
  protected toolLogs: ToolLog[] = [];
  protected retries = 0;
  protected maxRetries: number;

  constructor(role: AgentRole, runId: string, context: AgentContext, state: OrchestratorState, maxRetries = 2) {
    this.role = role;
    this.runId = runId;
    this.context = context;
    this.state = state;
    this.tokenTracker = new TokenTracker();
    this.maxRetries = maxRetries;
  }

  abstract run(): Promise<AgentResult>;

  /**
   * Emit an event via SSE
   */
  protected async emit(type: SSEEventType, data: unknown): Promise<void> {
    sseBroadcaster.emit(this.runId, type, data);
  }

  /**
   * Emit agent started event
   */
  protected async emitStarted(): Promise<void> {
    await this.emit(SSEEventType.AGENT_STARTED, { agent: this.role });
  }

  /**
   * Emit agent completed event
   */
  protected async emitCompleted(output?: any): Promise<void> {
    await this.emit(SSEEventType.AGENT_COMPLETED, { agent: this.role, output });
  }

  /**
   * Emit agent failed event
   */
  protected async emitFailed(error: string): Promise<void> {
    await this.emit(SSEEventType.AGENT_FAILED, { agent: this.role, error });
  }

  /**
   * Emit tool called event
   */
  protected async emitToolCalled(toolName: string, input: any): Promise<void> {
    await this.emit(SSEEventType.TOOL_CALLED, { agent: this.role, toolName, input });
  }

  /**
   * Emit tool completed event
   */
  protected async emitToolCompleted(toolName: string, output: any, durationMs: number): Promise<void> {
    await this.emit(SSEEventType.TOOL_COMPLETED, { agent: this.role, toolName, output, durationMs });
  }

  /**
   * Emit tool failed event
   */
  protected async emitToolFailed(toolName: string, error: string, durationMs: number): Promise<void> {
    await this.emit(SSEEventType.TOOL_FAILED, { agent: this.role, toolName, error, durationMs });
  }

  /**
   * Call a tool and return the result
   */
  protected async callTool(toolName: string, input: any): Promise<any> {
    const executor = getToolExecutor(toolName);
    if (!executor) {
      throw new Error(`Tool not found: ${toolName}`);
    }

    const startTime = Date.now();
    await this.emitToolCalled(toolName, input);

    try {
      const result = await executor(this.runId, input);
      const durationMs = Date.now() - startTime;
      await this.emitToolCompleted(toolName, result, durationMs);

      // Log tool call
      const toolLogRecord: ToolLog = {
        id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        runId: this.runId,
        agent: this.role,
        toolName,
        input,
        output: result,
        durationMs,
        success: true,
        createdAt: new Date().toISOString(),
      };
      this.toolLogs.push(toolLogRecord);

      await prisma.toolLog.create({
        data: {
          runId: this.runId,
          agent: this.role,
          toolName,
          input: JSON.stringify(input),
          output: JSON.stringify(result),
          durationMs,
          success: true,
        },
      });

      return result;
    } catch (error: any) {
      const durationMs = Date.now() - startTime;
      await this.emitToolFailed(toolName, error.message, durationMs);

      const toolLogRecord: ToolLog = {
        id: `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        runId: this.runId,
        agent: this.role,
        toolName,
        input,
        durationMs,
        success: false,
        error: error.message,
        createdAt: new Date().toISOString(),
      };
      this.toolLogs.push(toolLogRecord);

      await prisma.toolLog.create({
        data: {
          runId: this.runId,
          agent: this.role,
          toolName,
          input: JSON.stringify(input),
          durationMs,
          success: false,
          error: error.message,
        },
      });

      throw error;
    }
  }

  /**
   * Call active LLMProvider with system prompt and optional tool definitions
   */
  protected async callLLM(
    messages: AnthropicMessage[],
    toolNames?: string[]
  ): Promise<LLMChatResponse> {
    const systemPrompt = this.getSystemPrompt();
    const allTools = getAllTools();
    const selectedTools: Tool[] =
      toolNames && toolNames.length > 0
        ? allTools.filter((t) => toolNames.includes(t.name))
        : [];

    const model = getModelForAgent(this.role);
    const response = await callLLMWithProvider({
      messages,
      systemPrompt,
      tools: selectedTools,
      model,
      maxRetries: this.maxRetries,
    });
    this.tokenTracker.add(response.usage);

    return response;
  }

  /**
   * Call LLM with corrective retries for model quirks:
   * - empty responses (no text and no tool calls)
   * - malformed tool calls (unknown tool or Zod schema validation failure)
   * - invalid/missing JSON or domain validation failure
   */
  protected async callLLMWithCorrectiveRetry<T>(
    messages: AnthropicMessage[],
    options: {
      toolNames?: string[];
      validate: (response: LLMChatResponse) => T;
    }
  ): Promise<T> {
    const workingMessages: AnthropicMessage[] = [...messages];
    const allTools = getAllTools();
    const allowedTools = new Map<string, Tool>(
      (options.toolNames || [])
        .map((name) => allTools.find((t) => t.name === name))
        .filter((t): t is Tool => Boolean(t))
        .map((t) => [t.name, t])
    );

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      let response: LLMChatResponse | null = null;
      try {
        response = await this.callLLM(workingMessages, options.toolNames);

        // Guard 1: Empty response
        if (!response.content.trim() && response.toolCalls.length === 0) {
          throw new Error('Empty response from model (no text and no tool calls)');
        }

        // Guard 2: Validate every tool call against known tool names & Zod schemas
        for (const tc of response.toolCalls) {
          const toolDef = allowedTools.get(tc.name);
          if (!toolDef) {
            throw new MalformedToolCallError(
              `Unknown or disallowed tool "${tc.name}". Allowed tools: ${
                allowedTools.size > 0 ? Array.from(allowedTools.keys()).join(', ') : 'none'
              }.`
            );
          }
          const parsed = toolDef.zodSchema.safeParse(tc.input);
          if (!parsed.success) {
            throw new MalformedToolCallError(
              `Malformed arguments for tool "${tc.name}": ${parsed.error.issues
                .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
                .join('; ')}`
            );
          }
        }

        // Guard 3: Domain/JSON validation
        return options.validate(response);
      } catch (error: any) {
        // Non-corrective HTTP/API errors (auth, billing, etc.) bubble up immediately
        const isCorrectiveCandidate =
          error instanceof MalformedToolCallError ||
          error instanceof SyntaxError ||
          !error?.status;

        if (!isCorrectiveCandidate || attempt >= this.maxRetries) {
          throw error;
        }

        lastError = error;
        console.warn(
          `[CORRECTIVE RETRY ${attempt + 1}/${this.maxRetries}] ${this.role}: ${error.message}`
        );

        workingMessages.push({
          role: 'assistant',
          content: response?.content?.trim() || '(empty or malformed response)',
        });
        workingMessages.push({
          role: 'user',
          content:
            `Your previous response was invalid: ${error.message}. ` +
            `Please correct this and follow the exact requested format/tool schema.`,
        });
      }
    }

    throw lastError || new Error(`${this.role} failed after corrective retries`);
  }

  /**
   * Extract raw JSON from a response that may be wrapped in markdown fences
   */
  protected extractJson(text: string): string {
    const trimmed = text.trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) {
      return fenced[1].trim();
    }
    const firstBrace = trimmed.indexOf('{');
    const firstBracket = trimmed.indexOf('[');
    let start = -1;
    if (firstBrace !== -1 && firstBracket !== -1) {
      start = Math.min(firstBrace, firstBracket);
    } else {
      start = Math.max(firstBrace, firstBracket);
    }
    if (start > 0) {
      const endBrace = trimmed.lastIndexOf('}');
      const endBracket = trimmed.lastIndexOf(']');
      const end = Math.max(endBrace, endBracket);
      if (end > start) {
        return trimmed.slice(start, end + 1);
      }
    }
    return trimmed;
  }

  /**
   * Get system prompt for this agent
   */
  protected abstract getSystemPrompt(): string;

  /**
   * Build messages for LLM call including context.
   * Anthropic requires the first message to have role 'user'.
   */
  protected buildMessages(userPrompt: string): AnthropicMessage[] {
    const recent = this.context.previousMessages.slice(-10);
    const contextPrefix = recent.length > 0
      ? `Previous team activity:\n${recent.map(m => `- [${m.agent} turn ${m.turn}] ${m.content}`).join('\n')}\n\n`
      : '';

    return [
      {
        role: 'user',
        content: `${contextPrefix}${userPrompt}`,
      },
    ];
  }

  /**
   * Create audit log entry
   */
  protected async createAuditLog(action: string, riskLevel: 'LOW' | 'MEDIUM' | 'HIGH', details: any, approved = true): Promise<void> {
    await prisma.auditLog.create({
      data: {
        runId: this.runId,
        action,
        riskLevel,
        details: JSON.stringify(details),
        approved,
        approvedBy: 'system',
      }
    });
  }

  /**
   * Get token usage formatted for AgentResult
   */
  getTokenUsage(): { input: number; output: number } {
    const total = this.tokenTracker.getTotal();
    return {
      input: total.inputTokens,
      output: total.outputTokens,
    };
  }
}