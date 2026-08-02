import type { RerankItem, RerankResult, Reranker } from "./types";
import { cosineSimilarity, mockEmbed } from "./embeddings";

/** Deterministic lexical+embedding reranker for local/demo mode. */
export class MockReranker implements Reranker {
  readonly provider = "mock";
  readonly model: string;

  constructor(model = "mock-rerank-v1") {
    this.model = model;
  }

  async rerank(
    query: string,
    items: RerankItem[],
    topK: number,
  ): Promise<RerankResult> {
    const started = Date.now();
    const q = mockEmbed(query);
    const qTokens = new Set(
      query
        .toLowerCase()
        .split(/[^a-z0-9$]+/)
        .filter(Boolean),
    );

    const scored = items
      .map((item) => {
        const emb = mockEmbed(item.content);
        const semantic = cosineSimilarity(q, emb);
        const tokens = item.content
          .toLowerCase()
          .split(/[^a-z0-9$]+/)
          .filter(Boolean);
        let overlap = 0;
        for (const t of tokens) {
          if (qTokens.has(t)) overlap += 1;
        }
        const lexical = tokens.length === 0 ? 0 : overlap / Math.sqrt(tokens.length);
        const score = 0.65 * semantic + 0.35 * Math.min(1, lexical / 4);
        return { ...item, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    return {
      items: scored,
      latencyMs: Date.now() - started,
      model: this.model,
    };
  }
}
