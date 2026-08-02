import { describe, expect, it } from "vitest";
import { Capability, hasCapability, capabilitiesForRole } from "./capabilities";
import { roleAtLeast, OrganizationRole } from "./roles";
import { AssistantDecisionSchema, RefundPaymentArgsSchema } from "./schemas";

describe("RBAC capabilities", () => {
  it("grants owner all capabilities", () => {
    const caps = capabilitiesForRole(OrganizationRole.OWNER);
    expect(caps).toContain(Capability.ORGANIZATION_MANAGE);
    expect(caps).toContain(Capability.APPROVAL_REVIEW);
  });

  it("denies member approval.review", () => {
    expect(
      hasCapability(OrganizationRole.MEMBER, Capability.APPROVAL_REVIEW),
    ).toBe(false);
  });

  it("allows approver to review approvals", () => {
    expect(
      hasCapability(OrganizationRole.APPROVER, Capability.APPROVAL_REVIEW),
    ).toBe(true);
  });

  it("ranks owner above admin", () => {
    expect(roleAtLeast(OrganizationRole.OWNER, OrganizationRole.ADMIN)).toBe(
      true,
    );
    expect(roleAtLeast(OrganizationRole.MEMBER, OrganizationRole.ADMIN)).toBe(
      false,
    );
  });
});

describe("structured schemas", () => {
  it("validates assistant decision", () => {
    const parsed = AssistantDecisionSchema.parse({
      answer: "Approval is required.",
      confidence: "high",
      evidenceSufficient: true,
      citationChunkIds: ["chunk-1"],
      policyDecision: "REQUIRES_APPROVAL",
      decisionSummary: "Refunds over $500 require admin/owner approval.",
      proposedAction: {
        toolName: "refundPayment",
        arguments: {
          customerId: "CUS-1042",
          paymentId: "PAY-9007",
          amount: 750,
          currency: "USD",
          reason: "Service never delivered",
        },
        reason: "Customer reports undelivered service.",
      },
    });
    expect(parsed.policyDecision).toBe("REQUIRES_APPROVAL");
  });

  it("rejects invalid refund args", () => {
    expect(() =>
      RefundPaymentArgsSchema.parse({
        customerId: "CUS-1042",
        paymentId: "PAY-9007",
        amount: -1,
        currency: "USD",
        reason: "x",
      }),
    ).toThrow();
  });
});
