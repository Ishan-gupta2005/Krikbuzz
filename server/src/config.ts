import { z } from 'zod';

// Every setting the server reads from the environment, checked once at boot,
// so a missing value fails at start-up and not in the middle of a match.
const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  DATABASE_SSL: z.enum(['true', 'false']).default('false'),
  // Signs the login tokens. Anyone who knows it can log in as anyone.
  JWT_SECRET: z.string().min(16),
  // Optional. Needed only to run more than one instance.
  REDIS_URL: z.string().optional(),
  // Optional. Without a key, that provider is skipped.
  GEMINI_API_KEY: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  // Optional pair, for wicket alerts. Made with `npx web-push generate-vapid-keys`.
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  PORT: z.coerce.number().int().default(3000),
  SIM_INTERVAL_MS: z.coerce.number().int().min(500).max(3000).default(2000),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Print only the variable names and reasons, never the values.
  const problems = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid environment:\n${problems.join('\n')}`);
}
const env = parsed.data;

export const config = {
  databaseUrl: env.DATABASE_URL,
  databaseSsl: env.DATABASE_SSL === 'true',
  jwtSecret: env.JWT_SECRET,
  redisUrl: env.REDIS_URL,
  geminiKey: env.GEMINI_API_KEY,
  groqKey: env.GROQ_API_KEY,
  // Useful only together.
  vapidPublicKey: env.VAPID_PRIVATE_KEY ? env.VAPID_PUBLIC_KEY || undefined : undefined,
  vapidPrivateKey: env.VAPID_PRIVATE_KEY,
  port: env.PORT,
  simIntervalMs: env.SIM_INTERVAL_MS,
};
