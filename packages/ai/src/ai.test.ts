import { describe, expect, it } from "vitest";
import { reciprocalRankFusion } from "./fusion";
import { validateCitations } from "./citations";
import { chunkText } from "./chunking";
import { createMockAIStack } from "./providers/mock";
import { SHOWCASE_REFUND_QUESTION } from "@contextgate/shared";

describe("RRF fusion", () => {
  it("combines vector and keyword rankings", () => {
    const fused = reciprocalRankFusion([
      { id: "a", item: "a", vectorScore: 0.9, keywordScore: 0.1 },
      { id: "b", item: "b", vectorScore: 0.8, keywordScore: 0.8 },
      { id: "c", item: "c", vectorScore: 0.2, keywordScore: 0.9 },
    ]);
    expect(fused.map((f) => f.id).sort()).toEqual(["a", "b", "c"]);
    expect(fused[0]?.fusedScore).toBeGreaterThan(0);
    // Keyword-only specialist should not dominate a balanced candidate indefinitely;
    // both appear in the fused ranking with positive scores.
    expect(fused.every((f) => f.fusedScore > 0)).toBe(true);
  });
});

describe("citation validation", () => {
  it("drops invented citation ids", () => {
    const allowed = new Set(["c1"]);
    const meta = new Map([
      [
        "c1",
        {
          documentId: "d1",
          documentName: "Refund Policy",
          quote: "above $500",
        },
      ],
    ]);
    const result = validateCitations(["c1", "hallucinated"], allowed, meta);
    expect(result.citations).toHaveLength(1);
    expect(result.invalidIds).toEqual(["hallucinated"]);
  });
});

describe("chunking", () => {
  it("produces overlapping chunks for long text", () => {
    const text = "Paragraph one. ".repeat(200);
    const chunks = chunkText(text, { targetTokens: 80, overlapRatio: 0.2 });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]?.index).toBe(0);
  });
});

describe("mock structured decisions", () => {
  it("requires approval for showcase refund", async () => {
    const ai = createMockAIStack();
    const result = await ai.chat.generateStructured({
      messages: [
        {
          role: "system",
          content:
            "EVIDENCE\nchunk_id=chunk-refund\nRefunds above $500 require admin approval.\nchunk_id=chunk-sop\nNever delivered service may be refunded.",
        },
        { role: "user", content: SHOWCASE_REFUND_QUESTION },
      ],
      evidenceChunkIds: ["chunk-refund", "chunk-sop"],
    });
    expect(result.decision.policyDecision).toBe("REQUIRES_APPROVAL");
    expect(result.decision.proposedAction?.toolName).toBe("refundPayment");
  });
});
