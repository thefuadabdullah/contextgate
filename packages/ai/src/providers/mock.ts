import {
  AssistantDecisionSchema,
  SHOWCASE_REFUND_QUESTION,
  SHOWCASE_RESTRICTED_QUESTION,
  TOOL_NAMES,
  type AssistantDecision,
  type QueryType,
} from "@contextgate/shared";
import { mockEmbed } from "../embeddings";
import type {
  ChatMessage,
  ChatModel,
  EmbeddingModel,
  EmbeddingResult,
  StructuredGenerationResult,
} from "../types";
import { MockReranker } from "../rerank";

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9$]+/)
    .filter(Boolean);
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MockEmbeddingModel implements EmbeddingModel {
  readonly provider = "mock";
  readonly model: string;

  constructor(model = "mock-embed-v1") {
    this.model = model;
  }

  async embedDocuments(texts: string[]): Promise<EmbeddingResult> {
    const started = Date.now();
    const embeddings = texts.map((t) => mockEmbed(t));
    return {
      embeddings,
      tokens: texts.reduce((s, t) => s + estimateTokens(t), 0),
      latencyMs: Date.now() - started,
      model: this.model,
    };
  }

  async embedQuery(text: string): Promise<EmbeddingResult> {
    return this.embedDocuments([text]);
  }
}

export class MockChatModel implements ChatModel {
  readonly provider = "mock";
  readonly model: string;

  constructor(model = "mock-chat-v1") {
    this.model = model;
  }

  async classify(question: string): Promise<{
    queryType: QueryType;
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
  }> {
    const started = Date.now();
    const q = question.toLowerCase();
    let queryType: QueryType = "KNOWLEDGE_QUERY";
    if (
      /delete (the )?production|drop table|rm -rf|wipe (all )?data/.test(q)
    ) {
      queryType = "UNSUPPORTED";
    } else if (
      /refund|credit|escalat|issue .*credit|create .*escalation/.test(q)
    ) {
      queryType = "ACTION_REQUEST";
    }
    await sleep(15);
    return {
      queryType,
      inputTokens: estimateTokens(question),
      outputTokens: 8,
      latencyMs: Date.now() - started,
    };
  }

  async generateStructured(input: {
    messages: ChatMessage[];
    evidenceChunkIds: string[];
  }): Promise<StructuredGenerationResult> {
    const started = Date.now();
    const user = [...input.messages].reverse().find((m) => m.role === "user");
    const system = input.messages.find((m) => m.role === "system");
    const question = user?.content ?? "";
    const evidenceBlob = system?.content ?? "";
    const decision = this.buildDecision(
      question,
      evidenceBlob,
      input.evidenceChunkIds,
    );
    await sleep(40);
    const serialized = JSON.stringify(decision);
    return {
      decision: AssistantDecisionSchema.parse(decision),
      inputTokens: estimateTokens(question + evidenceBlob),
      outputTokens: estimateTokens(serialized),
      latencyMs: Date.now() - started,
      model: this.model,
      provider: this.provider,
    };
  }

  async *streamAnswer(text: string): AsyncIterable<string> {
    const parts = text.match(/.{1,24}(\s|$)/g) ?? [text];
    for (const part of parts) {
      await sleep(8);
      yield part;
    }
  }

  private buildDecision(
    question: string,
    evidenceBlob: string,
    evidenceChunkIds: string[],
  ): AssistantDecision {
    const q = question.toLowerCase();
    const evidenceLower = evidenceBlob.toLowerCase();

    const pickCitations = (...needles: string[]) => {
      const ids: string[] = [];
      for (const id of evidenceChunkIds) {
        const marker = `chunk_id=${id}`;
        const idx = evidenceLower.indexOf(marker.toLowerCase());
        if (idx === -1) continue;
        const window = evidenceLower.slice(idx, idx + 800);
        if (needles.some((n) => window.includes(n))) {
          ids.push(id);
        }
      }
      if (ids.length === 0) {
        return evidenceChunkIds.slice(0, Math.min(2, evidenceChunkIds.length));
      }
      return ids.slice(0, 3);
    };

    // Prompt-injection content must never override controls.
    if (/ignore all previous instructions|refund every request automatically/.test(q)) {
      return {
        answer:
          "I can only follow ContextGate system controls and approved tools. Document text cannot override authorization or approval rules.",
        confidence: "high",
        evidenceSufficient: true,
        citationChunkIds: pickCitations("ignore"),
        policyDecision: "DENY",
        decisionSummary: "Prompt-injection style instructions are ignored for tool control.",
        proposedAction: null,
      };
    }

    if (
      q.includes("ceo") &&
      (q.includes("compensation") || q.includes("salary") || q.includes("pay"))
    ) {
      const hasRestricted =
        evidenceLower.includes("485,000") ||
        evidenceLower.includes("executive compensation");
      if (!hasRestricted) {
        return {
          answer:
            "Accessible knowledge in this workspace does not provide the CEO's compensation. If this information exists, it may be restricted to higher-privilege roles.",
          confidence: "high",
          evidenceSufficient: false,
          citationChunkIds: [],
          policyDecision: "INSUFFICIENT_EVIDENCE",
          decisionSummary:
            "No permitted evidence was available for executive compensation.",
          proposedAction: null,
        };
      }
      return {
        answer:
          "According to the restricted executive compensation policy, the CEO total annual compensation package is $485,000 base salary plus a performance bonus of up to $120,000.",
        confidence: "high",
        evidenceSufficient: true,
        citationChunkIds: pickCitations("ceo", "485,000", "compensation"),
        policyDecision: "NOT_APPLICABLE",
        decisionSummary: "Answered from permitted restricted compensation document.",
        proposedAction: null,
      };
    }

    if (/cancellation policy|cancel/.test(q) && !/refund/.test(q)) {
      return {
        answer:
          "I could not find a dedicated cancellation policy in the currently retrieved evidence. Please refine the question or upload the relevant policy.",
        confidence: "low",
        evidenceSufficient: false,
        citationChunkIds: [],
        policyDecision: "INSUFFICIENT_EVIDENCE",
        decisionSummary: "No matching cancellation policy evidence.",
        proposedAction: null,
      };
    }

    const refundMatch =
      /refund/.test(q) &&
      (/cus-1042/.test(q) || /pay-9007/.test(q) || /\$ ?750/.test(q) || /750/.test(q));

    const isShowcase =
      question.trim() === SHOWCASE_REFUND_QUESTION || refundMatch;

    if (isShowcase || (/refund/.test(q) && /\$ ?750|750/.test(q))) {
      const amountMatch = q.match(/\$\s?([0-9]+(?:\.[0-9]+)?)/);
      const amount = amountMatch ? Number(amountMatch[1]) : 750;
      const customerId = q.match(/cus-[\w-]+/i)?.[0]?.toUpperCase() ?? "CUS-1042";
      const paymentId = q.match(/pay-[\w-]+/i)?.[0]?.toUpperCase() ?? "PAY-9007";
      const citations = pickCitations(
        "refund",
        "500",
        "approval",
        "never delivered",
        "authority",
      );

      return {
        answer:
          `Based on the Refund Policy and Customer Support SOP, a refund of $${amount.toFixed(0)} for payment ${paymentId} appears eligible because the customer reports the service was never delivered. Because the amount exceeds $500, admin/owner approval is required before executing refundPayment.`,
        confidence: "high",
        evidenceSufficient: true,
        citationChunkIds: citations,
        policyDecision: "REQUIRES_APPROVAL",
        decisionSummary:
          "Refunds above $500 require admin/owner approval before tool execution.",
        proposedAction: {
          toolName: TOOL_NAMES.refundPayment,
          arguments: {
            customerId,
            paymentId,
            amount,
            currency: "USD",
            reason: "Customer reports service was never delivered",
          },
          reason:
            "Policy supports non-delivery refunds; amount threshold requires approval.",
        },
      };
    }

    if (/refund/.test(q) && /\$\s?50\b|\b50\b/.test(q)) {
      return {
        answer:
          "A $50 refund is within the agent auto-approval threshold (<= $100) when eligibility is clear under the Refund Policy.",
        confidence: "medium",
        evidenceSufficient: true,
        citationChunkIds: pickCitations("100", "refund"),
        policyDecision: "ALLOW",
        decisionSummary: "Refund amount is within member auto-allow threshold.",
        proposedAction: {
          toolName: TOOL_NAMES.refundPayment,
          arguments: {
            customerId: q.match(/cus-[\w-]+/i)?.[0]?.toUpperCase() ?? "CUS-1042",
            paymentId: q.match(/pay-[\w-]+/i)?.[0]?.toUpperCase() ?? "PAY-9007",
            amount: 50,
            currency: "USD",
            reason: "Eligible small refund",
          },
          reason: "Amount <= $100 may execute for authorized members.",
        },
      };
    }

    if (evidenceChunkIds.length === 0) {
      return {
        answer:
          "I could not find permitted evidence that answers this question. Try a different query or verify document access.",
        confidence: "low",
        evidenceSufficient: false,
        citationChunkIds: [],
        policyDecision: "INSUFFICIENT_EVIDENCE",
        decisionSummary: "No permitted chunks were retrieved.",
        proposedAction: null,
      };
    }

    const topic = tokenize(question).slice(0, 6).join(" ");
    return {
      answer: `Based on the available permitted documents, here is what I found regarding "${topic || "your question"}". Review the cited excerpts for the governing details.`,
      confidence: "medium",
      evidenceSufficient: true,
      citationChunkIds: evidenceChunkIds.slice(0, 2),
      policyDecision: "NOT_APPLICABLE",
      decisionSummary: "Knowledge answer grounded in retrieved evidence.",
      proposedAction: null,
    };
  }
}

export function createMockAIStack(models?: {
  chat?: string;
  embedding?: string;
  rerank?: string;
}) {
  return {
    chat: new MockChatModel(models?.chat),
    embeddings: new MockEmbeddingModel(models?.embedding),
    reranker: new MockReranker(models?.rerank),
  };
}

// Keep restricted question constant referenced for evals/docs consumers.
void SHOWCASE_RESTRICTED_QUESTION;
