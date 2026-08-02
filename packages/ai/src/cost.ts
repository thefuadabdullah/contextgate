const COST_PER_1K: Record<string, { input: number; output: number; embed: number }> = {
  "mock-chat-v1": { input: 0.0001, output: 0.0002, embed: 0 },
  "mock-embed-v1": { input: 0, output: 0, embed: 0.00002 },
  default: { input: 0.001, output: 0.002, embed: 0.0001 },
};

export function estimateCostUsd(input: {
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  embeddingTokens?: number;
}): number {
  const rates = COST_PER_1K[input.model] ?? COST_PER_1K.default!;
  const inputTokens = input.inputTokens ?? 0;
  const outputTokens = input.outputTokens ?? 0;
  const embeddingTokens = input.embeddingTokens ?? 0;
  return (
    (inputTokens / 1000) * rates.input +
    (outputTokens / 1000) * rates.output +
    (embeddingTokens / 1000) * rates.embed
  );
}
