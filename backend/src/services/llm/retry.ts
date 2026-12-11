// Retry helper with exponential backoff for 429 rate-limits and 5xx transient errors

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  label?: string;
}

export function getHttpStatus(error: any): number | undefined {
  if (!error) return undefined;
  if (typeof error.status === 'number') return error.status;
  if (typeof error.statusCode === 'number') return error.statusCode;
  if (typeof error.code === 'number') return error.code;
  if (typeof error.message === 'string') {
    const match = error.message.match(/\b(429|500|502|503|504|529)\b/);
    if (match) return Number(match[1]);
  }
  return undefined;
}

export function isRetryableError(error: any): boolean {
  const status = getHttpStatus(error);
  if (status === 429) return true;
  if (status !== undefined && status >= 500 && status <= 599) return true;

  const msg = String(error?.message || '').toLowerCase();
  if (
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('overloaded') ||
    msg.includes('temporarily unavailable')
  ) {
    return true;
  }

  const code = String(error?.code || '').toUpperCase();
  if (['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', 'ECONNREFUSED'].includes(code)) {
    return true;
  }

  return false;
}

function extractRetryDelayMs(error: any): number | undefined {
  const retryAfterHeader = error?.headers?.['retry-after'] ?? error?.headers?.get?.('retry-after');
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 60_000);
    }
  }

  const msg = String(error?.message || '');
  const retryInMatch = msg.match(/retry(?:Delay| in)\s*[:=]?\s*"?(\d+(?:\.\d+)?)\s*s"?/i);
  if (retryInMatch) {
    const seconds = Number(retryInMatch[1]);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(Math.ceil(seconds * 1000), 60_000);
    }
  }

  return undefined;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 2000;
  const maxDelayMs = options.maxDelayMs ?? 30_000;
  const label = options.label ?? 'LLM';

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      if (attempt >= maxRetries || !isRetryableError(error)) {
        throw error;
      }

      const expDelay = Math.min(baseDelayMs * Math.pow(2, attempt), maxDelayMs);
      const jitter = Math.floor(Math.random() * 500);
      const hintedDelay = extractRetryDelayMs(error);
      const delayMs = Math.min(Math.max(expDelay + jitter, hintedDelay ?? 0), 60_000);

      const status = getHttpStatus(error);
      console.warn(
        `[RETRY] ${label} encountered ${status ? `HTTP ${status}` : 'transient error'} ` +
        `(attempt ${attempt + 1}/${maxRetries}); backing off ${delayMs}ms...`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError;
}
