import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  API_URL: z.string().url().default("http://localhost:4000"),
  API_PORT: z.coerce.number().default(4000),
  AUTH_SECRET: z.string().min(16),
  DEMO_PASSWORD: z.string().min(8).default("demo1234!"),
  DATABASE_PROVIDER: z.enum(["sqlite", "postgresql"]).default("sqlite"),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  QUEUE_MODE: z.enum(["memory", "redis"]).default("memory"),
  AI_PROVIDER: z.enum(["mock", "openai", "anthropic"]).default("mock"),
  AI_API_KEY: z.string().optional().default(""),
  AI_CHAT_MODEL: z.string().default("mock-chat-v1"),
  AI_EMBEDDING_MODEL: z.string().default("mock-embed-v1"),
  AI_RERANK_MODEL: z.string().default("mock-rerank-v1"),
  STORAGE_PROVIDER: z.enum(["local"]).default("local"),
  STORAGE_LOCAL_PATH: z.string().default("./uploads"),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(
  raw: Record<string, string | undefined> = process.env,
): AppEnv {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment: ${details}`);
  }
  return parsed.data;
}
