import type { AssistantDecision, QueryType } from "@contextgate/shared";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type StructuredGenerationResult = {
  decision: AssistantDecision;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  model: string;
  provider: string;
};

export type EmbeddingResult = {
  embeddings: number[][];
  tokens: number;
  latencyMs: number;
  model: string;
};

export type RerankItem = {
  id: string;
  content: string;
  metadata?: Record<string, unknown>;
};

export type RerankResult = {
  items: Array<RerankItem & { score: number }>;
  latencyMs: number;
  model: string;
};

export interface ChatModel {
  readonly provider: string;
  readonly model: string;
  generateStructured(input: {
    messages: ChatMessage[];
    evidenceChunkIds: string[];
  }): Promise<StructuredGenerationResult>;
  classify(question: string): Promise<{
    queryType: QueryType;
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
  }>;
  streamAnswer(text: string): AsyncIterable<string>;
}

export interface EmbeddingModel {
  readonly provider: string;
  readonly model: string;
  embedDocuments(texts: string[]): Promise<EmbeddingResult>;
  embedQuery(text: string): Promise<EmbeddingResult>;
}

export interface Reranker {
  readonly provider: string;
  readonly model: string;
  rerank(query: string, items: RerankItem[], topK: number): Promise<RerankResult>;
}

export type AIStack = {
  chat: ChatModel;
  embeddings: EmbeddingModel;
  reranker: Reranker;
};
