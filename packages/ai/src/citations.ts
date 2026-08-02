import type { Citation } from "@contextgate/shared";

export function validateCitations(
  citationChunkIds: string[],
  allowedChunkIds: ReadonlySet<string>,
  chunkMeta: Map<
    string,
    {
      documentId: string;
      documentName: string;
      page?: number;
      section?: string;
      quote?: string;
    }
  >,
): { citations: Citation[]; invalidIds: string[] } {
  const invalidIds: string[] = [];
  const citations: Citation[] = [];

  for (const chunkId of citationChunkIds) {
    if (!allowedChunkIds.has(chunkId)) {
      invalidIds.push(chunkId);
      continue;
    }
    const meta = chunkMeta.get(chunkId);
    if (!meta) {
      invalidIds.push(chunkId);
      continue;
    }
    citations.push({
      documentId: meta.documentId,
      documentName: meta.documentName,
      chunkId,
      page: meta.page,
      section: meta.section,
      quote: meta.quote,
    });
  }

  return { citations, invalidIds };
}
