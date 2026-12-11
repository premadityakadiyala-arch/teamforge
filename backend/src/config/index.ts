// Configuration module with Zod validation
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const booleanString = z
  .preprocess(
    (val) => (typeof val === 'string' ? val.trim().toLowerCase() : val),
    z.enum(['true', 'false']).default('false')
  )
  .transform((val) => val === 'true');

const optionalNonEmptyString = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  z.string().optional()
);

const configSchema = z
  .object({
    // Database
    DATABASE_URL: z.string().refine(
      (url) => url.startsWith('postgresql://') || url.startsWith('file:'),
      'DATABASE_URL must start with postgresql:// or file:'
    ),

    // Authentication
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    JWT_EXPIRES_IN: z.string().default('7d'),
    BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),

    // LLM Provider Selection
    LLM_PROVIDER: z.preprocess(
      (val) => (typeof val === 'string' ? val.trim().toLowerCase() : val),
      z.enum(['anthropic', 'gemini']).default('anthropic')
    ),
    MOCK_AGENTS: booleanString,

    // Anthropic API
    ANTHROPIC_API_KEY: optionalNonEmptyString,
    CLAUDE_MODEL: z.string().default('claude-sonnet-5-5'),
    CLAUDE_MODEL_PM: optionalNonEmptyString,
    CLAUDE_MODEL_ARCHITECT: optionalNonEmptyString,
    CLAUDE_MODEL_DEVELOPER: optionalNonEmptyString,
    CLAUDE_MODEL_REVIEWER: optionalNonEmptyString,
    ANTHROPIC_MODEL: optionalNonEmptyString,

    // Gemini API
    GEMINI_API_KEY: optionalNonEmptyString,
    GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
    GEMINI_MODEL_PM: optionalNonEmptyString,
    GEMINI_MODEL_ARCHITECT: optionalNonEmptyString,
    GEMINI_MODEL_DEVELOPER: optionalNonEmptyString,
    GEMINI_MODEL_REVIEWER: optionalNonEmptyString,

    // Server
    PORT: z.coerce.number().int().default(3001),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    FRONTEND_URL: z.string().url().default('http://localhost:5173'),

    // Rate Limiting
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().default(900000), // 15 minutes
    RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().default(100),

    // Run Limits & Pacing
    MAX_TURNS_PER_RUN: z.coerce.number().int().default(15),
    MAX_REVIEW_ROUNDS: z.coerce.number().int().default(3),
    MAX_RETRIES_PER_AGENT: z.coerce.number().int().default(2),
    TURN_DELAY_MS: z.coerce.number().int().min(0).optional(),

    // Workspace
    WORKSPACE_BASE_PATH: z.string().default('./workspace'),

    // Cost Control
    MAX_TOKENS_PER_RUN: z.coerce.number().int().default(100000),
    MAX_COST_PER_RUN_USD: z.coerce.number().default(5.0),
  })
  .superRefine((data, ctx) => {
    if (!data.MOCK_AGENTS && data.LLM_PROVIDER === 'anthropic') {
      if (
        !data.ANTHROPIC_API_KEY ||
        (!data.ANTHROPIC_API_KEY.startsWith('sk-ant-') && !data.ANTHROPIC_API_KEY.startsWith('sk-ant-test-'))
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ANTHROPIC_API_KEY'],
          message: 'ANTHROPIC_API_KEY is required and must start with sk-ant- when LLM_PROVIDER=anthropic',
        });
      }
    }

    if (!data.MOCK_AGENTS && data.LLM_PROVIDER === 'gemini') {
      if (!data.GEMINI_API_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['GEMINI_API_KEY'],
          message: 'GEMINI_API_KEY is required when LLM_PROVIDER=gemini',
        });
      }
    }
  });

type Config = z.infer<typeof configSchema>;

let config: Config;

try {
  config = configSchema.parse(process.env);
} catch (error) {
  if (error instanceof z.ZodError) {
    console.error('❌ Invalid configuration:');
    error.errors.forEach((e) => {
      console.error(`  ${e.path.join('.')}: ${e.message}`);
    });
    process.exit(1);
  }
  throw error;
}

export function getActiveProvider(): 'anthropic' | 'gemini' {
  const envProvider = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (envProvider === 'anthropic' || envProvider === 'gemini') {
    return envProvider;
  }
  return config.LLM_PROVIDER;
}

export function getModelForAgent(agentRole: string, provider = getActiveProvider()): string {
  if (provider === 'gemini') {
    const overrides: Record<string, string | undefined> = {
      PRODUCT_MANAGER: process.env.GEMINI_MODEL_PM || config.GEMINI_MODEL_PM,
      ARCHITECT: process.env.GEMINI_MODEL_ARCHITECT || config.GEMINI_MODEL_ARCHITECT,
      DEVELOPER: process.env.GEMINI_MODEL_DEVELOPER || config.GEMINI_MODEL_DEVELOPER,
      REVIEWER: process.env.GEMINI_MODEL_REVIEWER || config.GEMINI_MODEL_REVIEWER,
    };
    return overrides[agentRole] || process.env.GEMINI_MODEL || config.GEMINI_MODEL;
  }

  const overrides: Record<string, string | undefined> = {
    PRODUCT_MANAGER: process.env.CLAUDE_MODEL_PM || config.CLAUDE_MODEL_PM,
    ARCHITECT: process.env.CLAUDE_MODEL_ARCHITECT || config.CLAUDE_MODEL_ARCHITECT,
    DEVELOPER: process.env.CLAUDE_MODEL_DEVELOPER || config.CLAUDE_MODEL_DEVELOPER,
    REVIEWER: process.env.CLAUDE_MODEL_REVIEWER || config.CLAUDE_MODEL_REVIEWER,
  };
  return overrides[agentRole] || process.env.CLAUDE_MODEL || config.CLAUDE_MODEL;
}

export function getTurnDelayMs(isMock = false): number {
  if (process.env.TURN_DELAY_MS !== undefined && process.env.TURN_DELAY_MS.trim() !== '') {
    const parsed = Number(process.env.TURN_DELAY_MS);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  if (config.TURN_DELAY_MS !== undefined) {
    return config.TURN_DELAY_MS;
  }
  if (isMock) return 100;
  return getActiveProvider() === 'gemini' ? 4000 : 500;
}

export { config };
export type { Config };
