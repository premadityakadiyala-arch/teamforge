// Google Gemini provider implementation using @google/genai with native function calling
import { GoogleGenAI, type Content } from '@google/genai';
import { config } from '../../config/index.js';
import { toGeminiFunctionDeclarations } from '../../tools/index.js';
import type { ToolCall } from '@shared/types';
import { MalformedToolCallError, type LLMChatRequest, type LLMChatResponse, type LLMProvider } from './types.js';
import { withRetry } from './retry.js';

export class GeminiProvider implements LLMProvider {
  readonly name = 'gemini' as const;
  private client: GoogleGenAI;

  constructor(apiKey = config.GEMINI_API_KEY) {
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured');
    }
    this.client = new GoogleGenAI({ apiKey });
  }

  async chat(request: LLMChatRequest): Promise<LLMChatResponse> {
    const model = request.model || config.GEMINI_MODEL;
    const tools = request.tools || [];

    const contents: Content[] = request.messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    return withRetry(
      async () => {
        const generateConfig: Record<string, unknown> = {
          systemInstruction: request.systemPrompt,
          temperature: request.temperature ?? 0.1,
          maxOutputTokens: request.maxTokens ?? 8192,
        };

        if (tools.length > 0) {
          generateConfig.tools = [
            {
              functionDeclarations: toGeminiFunctionDeclarations(tools),
            },
          ];
        }

        const response = await this.client.models.generateContent({
          model,
          contents,
          config: generateConfig,
        });

        const textContent = response.text ?? '';
        const rawCalls = response.functionCalls || [];
        const toolCalls: ToolCall[] = [];

        for (const call of rawCalls) {
          if (!call || typeof call.name !== 'string' || call.name.trim() === '') {
            throw new MalformedToolCallError('Gemini returned a function call with a missing name.');
          }
          if (call.args !== undefined && (typeof call.args !== 'object' || call.args === null || Array.isArray(call.args))) {
            throw new MalformedToolCallError(`Gemini returned malformed args for tool "${call.name}".`);
          }
          toolCalls.push({
            name: call.name,
            input: (call.args ?? {}) as Record<string, unknown>,
          });
        }

        const usage = response.usageMetadata;
        const inputTokens = usage?.promptTokenCount ?? 0;
        const outputTokens =
          (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0);

        return {
          content: textContent,
          toolCalls,
          usage: {
            inputTokens,
            outputTokens,
          },
          model,
          provider: 'gemini',
        };
      },
      {
        maxRetries: Math.max(request.maxRetries ?? 3, 5),
        label: `Gemini(${model})`,
      }
    );
  }
}
