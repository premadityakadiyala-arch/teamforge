import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getAllTools, toGeminiFunctionDeclarations, toAnthropicToolSchema } from '../../tools/index.js';
import { withRetry, isRetryableError } from './retry.js';

describe('Zod tool schema conversion', () => {
  it('converts all Zod tool definitions to Gemini FunctionDeclarations and Anthropic tools from one source', () => {
    const tools = getAllTools();
    expect(tools.map((t) => t.name)).toEqual(['write_file', 'run_checker', 'search_docs']);

    const geminiDecls = toGeminiFunctionDeclarations(tools);
    expect(geminiDecls).toHaveLength(3);

    const writeFileDecl = geminiDecls.find((d) => d.name === 'write_file');
    expect(writeFileDecl).toBeDefined();
    expect(writeFileDecl?.parametersJsonSchema).toMatchObject({
      type: 'object',
      properties: {
        path: { type: 'string' },
        content: { type: 'string' },
      },
      required: ['path', 'content'],
    });

    const runCheckerDecl = geminiDecls.find((d) => d.name === 'run_checker');
    expect(runCheckerDecl?.parametersJsonSchema).toMatchObject({
      type: 'object',
      properties: {
        path: { type: 'string' },
        language: {
          type: 'string',
          enum: ['typescript', 'tsx', 'javascript', 'json', 'html', 'css'],
        },
      },
      required: ['path'],
    });

    const anthropicWrite = toAnthropicToolSchema(tools[0]);
    expect(anthropicWrite.input_schema).toEqual(writeFileDecl?.parametersJsonSchema);
  });
});

describe('Retry with exponential backoff for 429 and 5xx', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('identifies 429 and 5xx errors as retryable and 401/400 as non-retryable', () => {
    expect(isRetryableError({ status: 429, message: 'Too Many Requests' })).toBe(true);
    expect(isRetryableError({ status: 503, message: 'Service Unavailable' })).toBe(true);
    expect(isRetryableError({ message: '429 RESOURCE_EXHAUSTED' })).toBe(true);
    expect(isRetryableError({ status: 401, message: 'Invalid API key' })).toBe(false);
    expect(isRetryableError({ status: 400, message: 'Bad request' })).toBe(false);
  });

  it('retries 429 and 5xx and succeeds when subsequent call recovers', async () => {
    let attempts = 0;
    const result = await withRetry(
      async () => {
        attempts++;
        if (attempts === 1) {
          const err: any = new Error('Rate limit');
          err.status = 429;
          throw err;
        }
        if (attempts === 2) {
          const err: any = new Error('Server error');
          err.status = 502;
          throw err;
        }
        return 'ok';
      },
      { maxRetries: 3, baseDelayMs: 5, maxDelayMs: 20, label: 'TestRetry' }
    );

    expect(result).toBe('ok');
    expect(attempts).toBe(3);
  });

  it('does not retry non-retryable 401 errors', async () => {
    let attempts = 0;
    await expect(
      withRetry(
        async () => {
          attempts++;
          const err: any = new Error('Unauthorized');
          err.status = 401;
          throw err;
        },
        { maxRetries: 3, baseDelayMs: 5, label: 'TestNoRetry' }
      )
    ).rejects.toThrow('Unauthorized');

    expect(attempts).toBe(1);
  });
});
