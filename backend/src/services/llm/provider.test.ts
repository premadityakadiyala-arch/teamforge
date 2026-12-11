import { describe, it, expect, vi, beforeEach } from 'vitest';

const generateContentMock = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(() => ({
    models: {
      generateContent: generateContentMock,
    },
  })),
}));

describe('LLMProvider, GeminiProvider, retry backoff, and corrective retries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.DATABASE_URL = 'file:./dev.db';
    process.env.JWT_SECRET = 'test-jwt-secret-key-that-is-at-least-32-chars';
    process.env.LLM_PROVIDER = 'gemini';
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    process.env.MOCK_AGENTS = 'false';
  });

  it('GeminiProvider maps messages, Zod tools, native functionCalls, and usageMetadata', async () => {
    const { GeminiProvider } = await import('./geminiProvider.js');
    const { writeFileTool } = await import('../../tools/writeFile.js');

    generateContentMock.mockResolvedValueOnce({
      text: '',
      functionCalls: [
        { name: 'write_file', args: { path: 'src/App.tsx', content: 'export default function App() {}' } },
      ],
      usageMetadata: {
        promptTokenCount: 120,
        candidatesTokenCount: 45,
        thoughtsTokenCount: 15,
      },
    });

    const provider = new GeminiProvider('test-gemini-key');
    const res = await provider.chat({
      model: 'gemini-3.5-flash-lite',
      systemPrompt: 'You are Developer',
      messages: [
        { role: 'user', content: 'Build app' },
        { role: 'assistant', content: 'Planning...' },
      ],
      tools: [writeFileTool],
    });

    expect(res.provider).toBe('gemini');
    expect(res.model).toBe('gemini-3.5-flash-lite');
    expect(res.toolCalls).toEqual([
      { name: 'write_file', input: { path: 'src/App.tsx', content: 'export default function App() {}' } },
    ]);
    expect(res.usage).toEqual({ inputTokens: 120, outputTokens: 60 });

    const callArg = generateContentMock.mock.calls[0][0];
    expect(callArg.contents).toEqual([
      { role: 'user', parts: [{ text: 'Build app' }] },
      { role: 'model', parts: [{ text: 'Planning...' }] },
    ]);
    expect(callArg.config.tools[0].functionDeclarations[0].name).toBe('write_file');
  });

  it('GeminiProvider throws MalformedToolCallError when functionCall is malformed', async () => {
    const { GeminiProvider } = await import('./geminiProvider.js');
    const { MalformedToolCallError } = await import('./types.js');

    generateContentMock.mockResolvedValueOnce({
      text: '',
      functionCalls: [{ name: '', args: 'not-an-object' }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
    });

    const provider = new GeminiProvider('test-gemini-key');
    await expect(
      provider.chat({
        model: 'gemini-3.5-flash-lite',
        systemPrompt: 'System',
        messages: [{ role: 'user', content: 'Hi' }],
      })
    ).rejects.toBeInstanceOf(MalformedToolCallError);
  });

  it('withRetry applies exponential backoff on 429 and 5xx errors and fails immediately on 401', async () => {
    const { withRetry } = await import('./retry.js');

    let attempts = 0;
    const result = await withRetry(
      async () => {
        attempts++;
        if (attempts === 1) {
          const err: any = new Error('Too Many Requests');
          err.status = 429;
          throw err;
        }
        if (attempts === 2) {
          const err: any = new Error('Service Unavailable');
          err.status = 503;
          throw err;
        }
        return 'ok';
      },
      { maxRetries: 3, baseDelayMs: 5, maxDelayMs: 20, label: 'test' }
    );

    expect(result).toBe('ok');
    expect(attempts).toBe(3);

    let authAttempts = 0;
    await expect(
      withRetry(
        async () => {
          authAttempts++;
          const err: any = new Error('Unauthorized');
          err.status = 401;
          throw err;
        },
        { maxRetries: 3, baseDelayMs: 5, label: 'auth-test' }
      )
    ).rejects.toThrow('Unauthorized');
    expect(authAttempts).toBe(1);
  });

  it('BaseAgent corrective retry recovers from empty response, invalid JSON, and malformed tool args', async () => {
    const { BaseAgent } = await import('../../agents/base.js');
    const { AgentRole } = await import('@shared/types');
    const { createInitialState } = await import('../../orchestrator/types.js');

    class TestAgent extends BaseAgent {
      protected getSystemPrompt() {
        return 'Test system';
      }
      async run() {
        return { success: true, messages: [], toolLogs: [], auditLogs: [] };
      }
      async runJsonCheck() {
        return this.callLLMWithCorrectiveRetry([{ role: 'user', content: 'Return JSON' }], {
          validate: (res) => JSON.parse(this.extractJson(res.content)),
        });
      }
      async runToolCheck() {
        return this.callLLMWithCorrectiveRetry([{ role: 'user', content: 'Write file' }], {
          toolNames: ['write_file'],
          validate: (res) => res.toolCalls,
        });
      }
    }

    const state = createInitialState({
      id: 'run-1',
      userId: 'u-1',
      idea: 'todo app',
      status: 'PENDING',
      currentTurn: 0,
      reviewRounds: 0,
      pmPlan: null,
      architectDesign: null,
      workspacePath: null,
      finalZipPath: null,
      summary: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      messages: [],
      toolLogs: [],
      auditLogs: [],
    });

    const agent = new TestAgent(
      AgentRole.PRODUCT_MANAGER,
      'run-1',
      { runId: 'run-1', idea: 'todo app', currentTurn: 1, reviewRound: 0, previousMessages: [], previousToolLogs: [] },
      state,
      2
    );

    // 1. Empty -> 2. Invalid JSON -> 3. Valid JSON
    generateContentMock
      .mockResolvedValueOnce({ text: '   ', functionCalls: [], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 0 } })
      .mockResolvedValueOnce({ text: 'not valid json', functionCalls: [], usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 5 } })
      .mockResolvedValueOnce({ text: '{"ok": true}', functionCalls: [], usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 8 } });

    const jsonResult = await agent.runJsonCheck();
    expect(jsonResult).toEqual({ ok: true });
    expect(generateContentMock).toHaveBeenCalledTimes(3);

    // Malformed tool call (missing required content) -> valid tool call
    generateContentMock.mockClear();
    generateContentMock
      .mockResolvedValueOnce({
        text: '',
        functionCalls: [{ name: 'write_file', args: { path: 'a.txt' } }],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
      })
      .mockResolvedValueOnce({
        text: '',
        functionCalls: [{ name: 'write_file', args: { path: 'a.txt', content: 'hello' } }],
        usageMetadata: { promptTokenCount: 15, candidatesTokenCount: 10 },
      });

    const toolResult = await agent.runToolCheck();
    expect(toolResult).toEqual([{ name: 'write_file', input: { path: 'a.txt', content: 'hello' } }]);
    expect(generateContentMock).toHaveBeenCalledTimes(2);
  });
});
