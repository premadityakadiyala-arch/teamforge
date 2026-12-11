// LLM provider factory & shared cost/mock helpers
import { config, getActiveProvider } from '../../config/index.js';
import { AnthropicProvider } from './anthropicProvider.js';
import { GeminiProvider } from './geminiProvider.js';
import type { LLMChatRequest, LLMChatResponse, LLMProvider } from './types.js';

export { AnthropicProvider } from './anthropicProvider.js';
export { GeminiProvider } from './geminiProvider.js';
export { withRetry, isRetryableError, getHttpStatus } from './retry.js';
export { MalformedToolCallError, type LLMChatRequest, type LLMChatResponse, type LLMProvider, type LLMMessage } from './types.js';

let cachedAnthropic: AnthropicProvider | null = null;
let cachedGemini: GeminiProvider | null = null;

export function getLLMProvider(providerName = getActiveProvider()): LLMProvider {
  if (providerName === 'gemini') {
    if (!cachedGemini) {
      cachedGemini = new GeminiProvider(process.env.GEMINI_API_KEY || config.GEMINI_API_KEY);
    }
    return cachedGemini;
  }

  if (!cachedAnthropic) {
    cachedAnthropic = new AnthropicProvider(process.env.ANTHROPIC_API_KEY || config.ANTHROPIC_API_KEY);
  }
  return cachedAnthropic;
}

export function calculateCostUsd(
  inputTokens: number,
  outputTokens: number,
  model = config.CLAUDE_MODEL,
  provider = getActiveProvider()
): number {
  if (provider === 'gemini') {
    // Google AI Studio free tier models cost $0; paid Flash-Lite/Flash pricing is ~$0.10-$0.30/MTok in, ~$0.40-$2.50/MTok out
    return 0;
  }

  const m = model.toLowerCase();
  if (m.includes('haiku')) {
    return (inputTokens / 1_000_000) * 1 + (outputTokens / 1_000_000) * 5;
  }
  if (m.includes('opus')) {
    return (inputTokens / 1_000_000) * 15 + (outputTokens / 1_000_000) * 75;
  }
  return (inputTokens / 1_000_000) * 3 + (outputTokens / 1_000_000) * 15;
}

export function resetProviderCache(): void {
  cachedAnthropic = null;
  cachedGemini = null;
}

export type { ToolCall } from '@shared/types';
export type { LLMChatRequest as ChatRequest, LLMChatResponse as ChatResponse };
