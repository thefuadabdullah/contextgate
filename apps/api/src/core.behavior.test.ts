import { describe, expect, it } from "vitest";
import {
  OrganizationRole,
  RefundPaymentArgsSchema,
  hasCapability,
  Capability,
  roleAtLeast,
  evaluateApprovalRules,
  validateCitations,
  reciprocalRankFusion,
} from "./test-imports";

describe("authorization boundaries", () => {
  it("prevents members from reviewing approvals", () => {
    expect(
      hasCapability(OrganizationRole.MEMBER, Capability.APPROVAL_REVIEW),
    ).toBe(false);
    expect(
      hasCapability(OrganizationRole.APPROVER, Capability.APPROVAL_REVIEW),
    ).toBe(true);
  });

  it("requires admin+ for admin-gated approvals", () => {
    expect(roleAtLeast(OrganizationRole.APPROVER, OrganizationRole.ADMIN)).toBe(
      false,
    );
    expect(roleAtLeast(OrganizationRole.OWNER, OrganizationRole.ADMIN)).toBe(
      true,
    );
  });
});

describe("approval rule evaluation", () => {
  it("matches >$500 refund to admin rule", () => {
    const matched = evaluateApprovalRules({
      toolName: "refundPayment",
      args: { amount: 750 },
      rules: [
        {
          id: "1",
          name: "low",
          toolName: "refundPayment",
          minAmount: 0,
          maxAmount: 100,
          requiredRole: "MEMBER",
          priority: 10,
          enabled: true,
        },
        {
          id: "2",
          name: "mid",
          toolName: "refundPayment",
          minAmount: 100.01,
          maxAmount: 500,
          requiredRole: "APPROVER",
          priority: 20,
          enabled: true,
        },
        {
          id: "3",
          name: "high",
          toolName: "refundPayment",
          minAmount: 500.01,
          maxAmount: null,
          requiredRole: "ADMIN",
          priority: 30,
          enabled: true,
        },
      ],
    });
    expect(matched?.name).toBe("high");
    expect(matched?.requiredRole).toBe("ADMIN");
    expect(matched?.autoExecutable).toBe(false);
  });

  it("auto-executes member threshold refunds", () => {
    const matched = evaluateApprovalRules({
      toolName: "refundPayment",
      args: { amount: 50 },
      rules: [
        {
          id: "1",
          name: "low",
          toolName: "refundPayment",
          minAmount: 0,
          maxAmount: 100,
          requiredRole: "MEMBER",
          priority: 10,
          enabled: true,
        },
      ],
    });
    expect(matched?.autoExecutable).toBe(true);
  });
});

describe("tool argument validation", () => {
  it("accepts valid refund payload", () => {
    const parsed = RefundPaymentArgsSchema.parse({
      customerId: "CUS-1042",
      paymentId: "PAY-9007",
      amount: 750,
      currency: "USD",
      reason: "not delivered",
    });
    expect(parsed.amount).toBe(750);
  });
});

describe("citation + fusion guards", () => {
  it("rejects hallucinated citations", () => {
    const result = validateCitations(
      ["real", "fake"],
      new Set(["real"]),
      new Map([
        [
          "real",
          { documentId: "d", documentName: "Refund Policy", quote: "x" },
        ],
      ]),
    );
    expect(result.citations).toHaveLength(1);
    expect(result.invalidIds).toEqual(["fake"]);
  });

  it("fuses rankings stably", () => {
    const fused = reciprocalRankFusion([
      { id: "a", item: 1, vectorScore: 1, keywordScore: 0 },
      { id: "b", item: 2, vectorScore: 0.5, keywordScore: 1 },
    ]);
    expect(fused[0]?.id).toBeDefined();
  });
});
