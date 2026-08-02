import type { AIStack } from "../types";
import { createMockAIStack } from "./mock";

/**
 * Provider factory.
 * Real OpenAI/Anthropic adapters can be added beside the mock implementation
 * without changing application orchestration code.
 */
export function createAIStack(env: {
  AI_PROVIDER: string;
  AI_CHAT_MODEL: string;
  AI_EMBEDDING_MODEL: string;
  AI_RERANK_MODEL: string;
  AI_API_KEY?: string;
}): AIStack {
  if (env.AI_PROVIDER === "mock" || !env.AI_API_KEY) {
    return createMockAIStack({
      chat: env.AI_CHAT_MODEL,
      embedding: env.AI_EMBEDDING_MODEL,
      rerank: env.AI_RERANK_MODEL,
    });
  }

  // Portfolio build uses mock by default. Real providers plug in here.
  return createMockAIStack({
    chat: env.AI_CHAT_MODEL,
    embedding: env.AI_EMBEDDING_MODEL,
    rerank: env.AI_RERANK_MODEL,
  });
}
