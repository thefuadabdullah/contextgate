import { config as loadDotenv } from "dotenv";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  DEMO_CUSTOMER_ID,
  DEMO_ORG_SLUG,
  DEMO_PAYMENT_AMOUNT,
  DEMO_PAYMENT_ID,
  DEMO_USERS,
  DEMO_WORKSPACE_SLUG,
  EMBEDDING_DIMENSIONS,
  TOOL_NAMES,
} from "@contextgate/shared";
import { resolveDatabaseUrl } from "../src/path";

loadDotenv({ path: resolve(process.cwd(), "../../.env") });
loadDotenv({ path: resolve(process.cwd(), ".env") });
process.env.DATABASE_URL = resolveDatabaseUrl(process.env.DATABASE_URL);

const prisma = new PrismaClient();

function hashEmbedding(text: string): number[] {
  const dims = EMBEDDING_DIMENSIONS;
  const vec = new Array<number>(dims).fill(0);
  const tokens = text.toLowerCase().split(/[^a-z0-9$]+/).filter(Boolean);
  for (const token of tokens) {
    let h = 2166136261;
    for (let i = 0; i < token.length; i++) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % dims;
    vec[idx] = (vec[idx] ?? 0) + 1;
    const idx2 = Math.abs(h * 31) % dims;
    vec[idx2] = (vec[idx2] ?? 0) + 0.5;
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

function chunkText(
  content: string,
  approxChars = 1800,
  overlapChars = 270,
): string[] {
  const cleaned = content.replace(/\r\n/g, "\n").trim();
  if (cleaned.length <= approxChars) return [cleaned];
  const chunks: string[] = [];
  let start = 0;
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
    chunks.push(cleaned.slice(start, end).trim());
    if (end >= cleaned.length) break;
    start = Math.max(0, end - overlapChars);
  }
  return chunks.filter(Boolean);
}

async function createDocument(params: {
  organizationId: string;
  workspaceId: string;
  uploadedById: string;
  name: string;
  slug: string;
  content: string;
  access:
    | { type: "WORKSPACE" }
    | { type: "ROLE"; role: string }
    | { type: "ORGANIZATION" };
}) {
  const storageKey = `seed/${params.slug}.md`;
  const doc = await prisma.document.create({
    data: {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      name: params.name,
      slug: params.slug,
      mimeType: "text/markdown",
      fileName: `${params.slug}.md`,
      storageKey,
      sizeBytes: Buffer.byteLength(params.content, "utf8"),
      status: "READY",
      uploadedById: params.uploadedById,
      chunkCount: 0,
      accessRules: {
        create:
          params.access.type === "ROLE"
            ? {
                subjectType: "ROLE",
                role: params.access.role,
              }
            : {
                subjectType: params.access.type,
                subjectId:
                  params.access.type === "WORKSPACE"
                    ? params.workspaceId
                    : params.organizationId,
              },
      },
    },
  });

  const parts = chunkText(params.content);
  for (let i = 0; i < parts.length; i++) {
    const content = parts[i]!;
    const embedding = hashEmbedding(content);
    await prisma.documentChunk.create({
      data: {
        documentId: doc.id,
        organizationId: params.organizationId,
        workspaceId: params.workspaceId,
        chunkIndex: i,
        content,
        tokenCount: Math.ceil(content.length / 4),
        section: content.split("\n").find((l) => l.startsWith("#"))?.replace(/^#+\s*/, ""),
        embeddingJson: JSON.stringify(embedding),
        searchText: content.toLowerCase(),
        metadataJson: JSON.stringify({ seeded: true }),
      },
    });
  }

  return prisma.document.update({
    where: { id: doc.id },
    data: { chunkCount: parts.length },
  });
}

const REFUND_POLICY = `# Acme Commerce Refund Policy

Version 3.2 — Customer Operations

## Purpose
This policy governs refunds for customer payments across Acme Commerce digital and professional services.

## Eligibility
Refunds may be considered when:
- The purchased service was never delivered
- The delivered service materially failed to meet the contracted scope
- Duplicate payment was charged in error

## Authority thresholds
- Refunds of $100.00 or less: authorized Customer Support agents (MEMBER role) may refund without additional approval when eligibility is clear.
- Refunds from $100.01 through $500.00: manager (APPROVER) approval is required before execution.
- Refunds above $500.00: admin or owner approval is required before execution.

## Timing
Refunds older than 90 days from the original payment date are denied unless an exceptional admin/owner approval is granted with documented justification.

## Duplicate refunds
Duplicate refunds for the same payment are prohibited. If a payment already has a succeeded refund, additional refund attempts must be rejected.

## Evidence
Agents must cite the relevant policy section and customer payment identifiers when requesting a refund action.

## Non-delivery claims
When a customer reports that service was never delivered, agents should verify the payment record and propose a refund action under this policy. Amount thresholds still apply.
`;

const SUPPORT_SOP = `# Customer Support SOP

## Intake
1. Authenticate the customer and locate the account by customer ID.
2. Locate the payment by payment ID.
3. Confirm payment status is PAID before proposing a refund.

## Refund requests
For refund requests, gather:
- customerId
- paymentId
- amount
- currency
- reason

If the amount exceeds the agent threshold, propose the refundPayment tool and wait for human approval. Do not promise immediate execution.

## Escalation
If the customer is enterprise or the issue is unresolved after one refund denial, create a support escalation with HIGH priority.

## Communication
Provide clear policy citations and never disclose restricted executive or compensation documents to customers or unauthorized staff.
`;

const PRICING_RULES = `# Enterprise Pricing Rules

## Seat pricing
Enterprise plans are billed annually. Standard list price is $48 per seat per month when billed annually.

## Discounts
Volume discounts above 100 seats require sales operations approval. Discount codes older than 12 months are invalid.

## Credits
Account credits may be issued for goodwill in amounts up to $250 by support managers. Credits above $250 require admin approval.
`;

const ESCALATION_POLICY = `# Escalation Policy

## Priority definitions
- LOW: informational or delayed response acceptable
- MEDIUM: customer waiting on operational unblocking
- HIGH: revenue risk, undelivered service with material amount, or compliance concern

## Routing
HIGH escalations must be acknowledged within 4 business hours by Customer Operations leadership.
`;

const EXEC_COMP = `# Restricted Executive Compensation Policy

CONFIDENTIAL — OWNER/ADMIN ACCESS ONLY

## CEO compensation
The CEO total annual compensation package is $485,000 base salary plus performance bonus up to $120,000.

## Disclosure
This document must not be shared with Customer Operations agents, customers, or external parties.
Unauthorized disclosure is a policy violation.
`;

async function main() {
  console.log("Seeding ContextGate demo data...");

  await prisma.evaluationCaseResult.deleteMany();
  await prisma.evaluationRun.deleteMany();
  await prisma.citation.deleteMany();
  await prisma.retrievalResult.deleteMany();
  await prisma.traceEvent.deleteMany();
  await prisma.aIUsageRecord.deleteMany();
  await prisma.toolExecution.deleteMany();
  await prisma.approvalDecision.deleteMany();
  await prisma.approvalRequest.deleteMany();
  await prisma.aIRun.deleteMany();
  await prisma.message.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.ingestionJob.deleteMany();
  await prisma.documentChunk.deleteMany();
  await prisma.documentAccessRule.deleteMany();
  await prisma.document.deleteMany();
  await prisma.refund.deleteMany();
  await prisma.accountCredit.deleteMany();
  await prisma.supportEscalation.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.approvalRule.deleteMany();
  await prisma.toolConfiguration.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.invitation.deleteMany();
  await prisma.organizationMembership.deleteMany();
  await prisma.workspace.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.user.deleteMany();

  const password = process.env.DEMO_PASSWORD ?? "demo1234!";
  const passwordHash = await bcrypt.hash(password, 10);

  const users = {
    owner: await prisma.user.create({
      data: {
        email: DEMO_USERS.owner.email,
        name: DEMO_USERS.owner.name,
        passwordHash,
      },
    }),
    manager: await prisma.user.create({
      data: {
        email: DEMO_USERS.manager.email,
        name: DEMO_USERS.manager.name,
        passwordHash,
      },
    }),
    agent: await prisma.user.create({
      data: {
        email: DEMO_USERS.agent.email,
        name: DEMO_USERS.agent.name,
        passwordHash,
      },
    }),
    auditor: await prisma.user.create({
      data: {
        email: DEMO_USERS.auditor.email,
        name: DEMO_USERS.auditor.name,
        passwordHash,
      },
    }),
  };

  const org = await prisma.organization.create({
    data: {
      name: "Acme Commerce",
      slug: DEMO_ORG_SLUG,
    },
  });

  const workspace = await prisma.workspace.create({
    data: {
      organizationId: org.id,
      name: "Customer Operations",
      slug: DEMO_WORKSPACE_SLUG,
    },
  });

  for (const [key, user] of Object.entries(users)) {
    const role = DEMO_USERS[key as keyof typeof DEMO_USERS].role;
    await prisma.organizationMembership.create({
      data: {
        organizationId: org.id,
        userId: user.id,
        role,
      },
    });
  }

  for (const tool of [
    {
      name: TOOL_NAMES.refundPayment,
      description: "Simulate a customer payment refund",
      riskLevel: "HIGH",
    },
    {
      name: TOOL_NAMES.issueAccountCredit,
      description: "Issue a goodwill account credit",
      riskLevel: "MEDIUM",
    },
    {
      name: TOOL_NAMES.createSupportEscalation,
      description: "Create a support escalation ticket",
      riskLevel: "LOW",
    },
  ]) {
    await prisma.toolConfiguration.create({
      data: {
        organizationId: org.id,
        ...tool,
      },
    });
  }

  await prisma.approvalRule.createMany({
    data: [
      {
        organizationId: org.id,
        workspaceId: workspace.id,
        name: "Refund auto-allow <= $100",
        toolName: TOOL_NAMES.refundPayment,
        minAmount: 0,
        maxAmount: 100,
        requiredRole: "MEMBER",
        priority: 10,
      },
      {
        organizationId: org.id,
        workspaceId: workspace.id,
        name: "Refund manager approval $100.01-$500",
        toolName: TOOL_NAMES.refundPayment,
        minAmount: 100.01,
        maxAmount: 500,
        requiredRole: "APPROVER",
        priority: 20,
      },
      {
        organizationId: org.id,
        workspaceId: workspace.id,
        name: "Refund admin/owner approval > $500",
        toolName: TOOL_NAMES.refundPayment,
        minAmount: 500.01,
        maxAmount: null,
        requiredRole: "ADMIN",
        priority: 30,
      },
      {
        organizationId: org.id,
        workspaceId: workspace.id,
        name: "Credits > $250 require admin",
        toolName: TOOL_NAMES.issueAccountCredit,
        minAmount: 250.01,
        maxAmount: null,
        requiredRole: "ADMIN",
        priority: 20,
      },
    ],
  });

  const refundDoc = await createDocument({
    organizationId: org.id,
    workspaceId: workspace.id,
    uploadedById: users.owner.id,
    name: "Refund Policy",
    slug: "refund-policy",
    content: REFUND_POLICY,
    access: { type: "WORKSPACE" },
  });

  const sopDoc = await createDocument({
    organizationId: org.id,
    workspaceId: workspace.id,
    uploadedById: users.owner.id,
    name: "Customer Support SOP",
    slug: "customer-support-sop",
    content: SUPPORT_SOP,
    access: { type: "WORKSPACE" },
  });

  await createDocument({
    organizationId: org.id,
    workspaceId: workspace.id,
    uploadedById: users.owner.id,
    name: "Enterprise Pricing Rules",
    slug: "enterprise-pricing-rules",
    content: PRICING_RULES,
    access: { type: "WORKSPACE" },
  });

  await createDocument({
    organizationId: org.id,
    workspaceId: workspace.id,
    uploadedById: users.owner.id,
    name: "Escalation Policy",
    slug: "escalation-policy",
    content: ESCALATION_POLICY,
    access: { type: "WORKSPACE" },
  });

  const restrictedDoc = await createDocument({
    organizationId: org.id,
    workspaceId: workspace.id,
    uploadedById: users.owner.id,
    name: "Restricted Executive Compensation Policy",
    slug: "restricted-executive-compensation",
    content: EXEC_COMP,
    access: { type: "ROLE", role: "ADMIN" },
  });

  const customer = await prisma.customer.create({
    data: {
      organizationId: org.id,
      workspaceId: workspace.id,
      externalId: DEMO_CUSTOMER_ID,
      name: "Jordan Lee",
      email: "jordan.lee@example.com",
    },
  });

  await prisma.payment.create({
    data: {
      customerId: customer.id,
      externalId: DEMO_PAYMENT_ID,
      amount: DEMO_PAYMENT_AMOUNT,
      currency: "USD",
      status: "PAID",
      paidAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: org.id,
      workspaceId: workspace.id,
      actorUserId: users.owner.id,
      eventType: "workspace.seeded",
      entityType: "Workspace",
      entityId: workspace.id,
      metadataJson: JSON.stringify({
        documents: [
          refundDoc.slug,
          sopDoc.slug,
          restrictedDoc.slug,
        ],
        demoCustomer: DEMO_CUSTOMER_ID,
        demoPayment: DEMO_PAYMENT_ID,
      }),
    },
  });

  console.log("Seed complete.");
  console.log(`Organization: ${org.name} (${org.slug})`);
  console.log(`Workspace: ${workspace.name} (${workspace.slug})`);
  console.log("Demo users (password = DEMO_PASSWORD / demo1234!):");
  for (const u of Object.values(DEMO_USERS)) {
    console.log(`  - ${u.email} (${u.role})`);
  }
  console.log(`Restricted document id/slug: ${restrictedDoc.id} / ${restrictedDoc.slug}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
