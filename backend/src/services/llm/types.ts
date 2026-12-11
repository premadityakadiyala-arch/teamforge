// Provider-agnostic LLM interface and shared error types
import type { AnthropicMessage, ToolCall } from '@shared/types';
import type { Tool } from '../../tools/index.js';

export type LLMMessage = AnthropicMessage;

export interface LLMChatRequest {
  messages: LLMMessage[];
  systemPrompt: string;
  tools?: Tool[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
  maxRetries?: number;
}

export interface LLMChatResponse {
  content: string;
  toolCalls: ToolCall[];
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
  model: string;
  provider: 'anthropic' | 'gemini' | 'mock';
}

export interface LLMProvider {
  readonly name: 'anthropic' | 'gemini';
  chat(request: LLMChatRequest): Promise<LLMChatResponse>;
}

export class MalformedToolCallError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MalformedToolCallError';
  }
}
