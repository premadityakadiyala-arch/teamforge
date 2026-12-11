// Anthropic Claude provider implementation
import { Anthropic } from '@anthropic-ai/sdk';
import { config } from '../../config/index.js';
import { toAnthropicToolSchema } from '../../tools/index.js';
import type { ToolCall } from '@shared/types';
import type { LLMChatRequest, LLMChatResponse, LLMProvider } from './types.js';
import { withRetry } from './retry.js';

export class AnthropicProvider implements LLMProvider {
  readonly name = 'anthropic' as const;
  private client: Anthropic;

  constructor(apiKey = config.ANTHROPIC_API_KEY) {
    this.client = new Anthropic({
      apiKey: apiKey || 'missing-anthropic-api-key',
    });
  }

  async chat(request: LLMChatRequest): Promise<LLMChatResponse> {
    const model = request.model || config.CLAUDE_MODEL;
    const tools = request.tools || [];

    return withRetry(
      async () => {
        const params: Anthropic.MessageCreateParamsNonStreaming = {
          model,
          max_tokens: request.maxTokens ?? 8192,
          temperature: request.temperature ?? 0.1,
          system: request.systemPrompt,
          messages: request.messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        };

        if (tools.length > 0) {
          params.tools = tools.map(toAnthropicToolSchema) as Anthropic.Tool[];
        }

        const response = await this.client.messages.create(params);

        const toolCalls: ToolCall[] = [];
        let textContent = '';

        for (const block of response.content) {
          if (block.type === 'text') {
            textContent += block.text;
          } else if (block.type === 'tool_use') {
            toolCalls.push({
              name: block.name,
              input: (block.input && typeof block.input === 'object' ? block.input : {}) as Record<string, unknown>,
            });
          }
        }

        return {
          content: textContent,
          toolCalls,
          usage: {
            inputTokens: response.usage.input_tokens,
            outputTokens: response.usage.output_tokens,
          },
          model,
          provider: 'anthropic',
        };
      },
      {
        maxRetries: Math.max(request.maxRetries ?? 3, 4),
        label: `Anthropic(${model})`,
      }
    );
  }
}
