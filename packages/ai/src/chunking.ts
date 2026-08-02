import { CHUNK_OVERLAP_RATIO, CHUNK_TARGET_TOKENS } from "@contextgate/shared";

export type ChunkOptions = {
  targetTokens?: number;
  overlapRatio?: number;
};

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function chunkText(
  content: string,
  options: ChunkOptions = {},
): Array<{ content: string; tokenCount: number; index: number }> {
  const targetTokens = options.targetTokens ?? CHUNK_TARGET_TOKENS;
  const overlapRatio = options.overlapRatio ?? CHUNK_OVERLAP_RATIO;
  const approxChars = targetTokens * 4;
  const overlapChars = Math.floor(approxChars * overlapRatio);
  const cleaned = content.replace(/\r\n/g, "\n").trim();
  if (!cleaned) return [];
  if (cleaned.length <= approxChars) {
    return [{ content: cleaned, tokenCount: estimateTokens(cleaned), index: 0 }];
  }

  const chunks: Array<{ content: string; tokenCount: number; index: number }> = [];
  let start = 0;
  let index = 0;
  while (start < cleaned.length) {
    let end = Math.min(start + approxChars, cleaned.length);
    if (end < cleaned.length) {
      const slice = cleaned.slice(start, end);
      const lastBreak = Math.max(
        slice.lastIndexOf("\n\n"),
        slice.lastIndexOf(". "),
        slice.lastIndexOf("\n"),
      );
      if (lastBreak > approxChars * 0.4) {
        end = start + lastBreak + 1;
      }
    }
    const part = cleaned.slice(start, end).trim();
    if (part) {
      chunks.push({ content: part, tokenCount: estimateTokens(part), index });
      index += 1;
    }
    if (end >= cleaned.length) break;
    start = Math.max(0, end - overlapChars);
  }
  return chunks;
}
