// Configuration module with Zod validation
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const configSchema = z.object({
  // Database
  DATABASE_URL: z.string().refine(
    (url) => url.startsWith('postgresql://') || url.startsWith('file:'),
    'DATABASE_URL must start with postgresql:// or file:'
  ),

  // Authentication
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),

  // Anthropic API
  ANTHROPIC_API_KEY: z.string().refine(
    (key) => key.startsWith('sk-ant-') || key.startsWith('sk-ant-test-'),
    'ANTHROPIC_API_KEY must start with sk-ant-'
  ),
  ANTHROPIC_MODEL: z.string().default('claude-3-5-sonnet-20241022'),

  // Server
  PORT: z.coerce.number().int().default(3001),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().default(900000), // 15 minutes
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().default(100),

  // Run Limits
  MAX_TURNS_PER_RUN: z.coerce.number().int().default(15),
  MAX_REVIEW_ROUNDS: z.coerce.number().int().default(3),
  MAX_RETRIES_PER_AGENT: z.coerce.number().int().default(2),

  // Workspace
  WORKSPACE_BASE_PATH: z.string().default('./workspace'),

  // Cost Control
  MAX_TOKENS_PER_RUN: z.coerce.number().int().default(100000),
  MAX_COST_PER_RUN_USD: z.coerce.number().default(5.0),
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

export { config };
export type { Config };