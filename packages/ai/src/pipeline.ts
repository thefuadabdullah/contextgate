import {
  MAX_CONTEXT_CHUNKS,
  RELEVANCE_THRESHOLD,
  RERANK_TOP_K,
  RETRIEVAL_TOP_K,
  type RetrievalCandidate,
} from "@contextgate/shared";
import { cosineSimilarity } from "./embeddings";
import { reciprocalRankFusion } from "./fusion";
import type { EmbeddingModel, Reranker } from "./types";

export type RetrievableChunk = {
  chunkId: string;
  documentId: string;
  documentName: string;
  content: string;
  section?: string | null;
  page?: number | null;
  embedding: number[];
  searchText: string;
};

export async function runHybridRetrieval(input: {
  query: string;
  chunks: RetrievableChunk[];
  embeddings: EmbeddingModel;
  reranker: Reranker;
  topK?: number;
  rerankTopK?: number;
  maxContext?: number;
  relevanceThreshold?: number;
}): Promise<{
  candidates: RetrievalCandidate[];
  selected: RetrievalCandidate[];
  queryEmbeddingTokens: number;
  embeddingLatencyMs: number;
  rerankLatencyMs: number;
}> {
  const topK = input.topK ?? RETRIEVAL_TOP_K;
  const rerankTopK = input.rerankTopK ?? RERANK_TOP_K;
  const maxContext = input.maxContext ?? MAX_CONTEXT_CHUNKS;
  const threshold = input.relevanceThreshold ?? RELEVANCE_THRESHOLD;

  const embedded = await input.embeddings.embedQuery(input.query);
  const queryVec = embedded.embeddings[0] ?? [];
  const queryTokens = new Set(
    input.query
      .toLowerCase()
      .split(/[^a-z0-9$]+/)
      .filter(Boolean),
  );

  const scored = input.chunks.map((chunk) => {
    const vectorScore = cosineSimilarity(queryVec, chunk.embedding);
    const tokens = chunk.searchText.split(/[^a-z0-9$]+/).filter(Boolean);
    let hits = 0;
    for (const t of tokens) {
      if (queryTokens.has(t)) hits += 1;
    }
    const keywordScore =
      tokens.length === 0 ? 0 : hits / Math.sqrt(Math.max(tokens.length, 1));
    return {
      id: chunk.chunkId,
      item: chunk,
      vectorScore,
      keywordScore,
    };
  });

  const fused = reciprocalRankFusion(scored).slice(0, topK);
  const reranked = await input.reranker.rerank(
    input.query,
    fused.map((f) => ({
      id: f.id,
      content: f.item.content,
      metadata: {
        documentId: f.item.documentId,
        documentName: f.item.documentName,
      },
    })),
    rerankTopK,
  );

  const rerankMap = new Map(reranked.items.map((i) => [i.id, i.score]));
  const candidates: RetrievalCandidate[] = fused.map((f, index) => {
    const rerankerScore = rerankMap.get(f.id);
    return {
      chunkId: f.item.chunkId,
      documentId: f.item.documentId,
      documentName: f.item.documentName,
      content: f.item.content,
      section: f.item.section ?? undefined,
      page: f.item.page ?? undefined,
      vectorScore: Number(f.vectorScore.toFixed(4)),
      keywordScore: Number(f.keywordScore.toFixed(4)),
      fusedScore: Number(f.fusedScore.toFixed(6)),
      rerankerScore:
        rerankerScore === undefined
          ? undefined
          : Number(rerankerScore.toFixed(4)),
      rank: index + 1,
      selected: false,
    };
  });

  candidates.sort((a, b) => {
    const as = a.rerankerScore ?? a.fusedScore;
    const bs = b.rerankerScore ?? b.fusedScore;
    return bs - as;
  });
  candidates.forEach((c, idx) => {
    c.rank = idx + 1;
  });

  const selected = candidates
    .filter((c) => (c.rerankerScore ?? c.fusedScore) >= threshold)
    .slice(0, maxContext);
  for (const s of selected) {
    s.selected = true;
  }

  return {
    candidates,
    selected,
    queryEmbeddingTokens: embedded.tokens,
    embeddingLatencyMs: embedded.latencyMs,
    rerankLatencyMs: reranked.latencyMs,
  };
}
