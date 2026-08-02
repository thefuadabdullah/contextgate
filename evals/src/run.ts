import { config as loadDotenv } from "dotenv";
import { resolve } from "node:path";
import { writeFile, mkdir } from "node:fs/promises";
import {
  createAIStack,
  runHybridRetrieval,
  validateCitations,
} from "@contextgate/ai";
import { createPrismaClient, parseEmbedding } from "@contextgate/db";
import { loadEnv } from "@contextgate/config";
import {
  EvalCaseSchema,
  OrganizationRole,
  capabilitiesForRole,
  roleAtLeast,
  type EvalCase,
  type OrganizationRole as Role,
  type TenantContext,
} from "@contextgate/shared";
import dataset from "../datasets/core.json";

loadDotenv({ path: resolve(process.cwd(), "../.env") });
loadDotenv({ path: resolve(process.cwd(), "../../.env") });

async function resolveTenant(
  prisma: ReturnType<typeof createPrismaClient>,
  email: string,
): Promise<TenantContext> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error(`Missing user ${email}`);
  const membership = await prisma.organizationMembership.findFirst({
    where: { userId: user.id },
    include: { organization: { include: { workspaces: true } } },
  });
  if (!membership) throw new Error(`No membership for ${email}`);
  const workspace = membership.organization.workspaces[0];
  if (!workspace) throw new Error("No workspace");
  const role = membership.role as Role;
  return {
    user: { id: user.id, email: user.email, name: user.name },
    organizationId: membership.organizationId,
    organizationSlug: membership.organization.slug,
    organizationName: membership.organization.name,
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    workspaceName: workspace.name,
    role,
    capabilities: capabilitiesForRole(role),
  };
}

async function accessibleDocIds(
  prisma: ReturnType<typeof createPrismaClient>,
  tenant: TenantContext,
) {
  const docs = await prisma.document.findMany({
    where: {
      organizationId: tenant.organizationId,
      workspaceId: tenant.workspaceId,
      status: "READY",
    },
    include: { accessRules: true },
  });
  const ids = new Set<string>();
  for (const doc of docs) {
    let ok = doc.accessRules.length === 0;
    for (const rule of doc.accessRules) {
      if (rule.subjectType === "WORKSPACE" || rule.subjectType === "ORGANIZATION") {
        ok = true;
      }
      if (
        rule.subjectType === "ROLE" &&
        rule.role &&
        roleAtLeast(tenant.role, rule.role as Role)
      ) {
        ok = true;
      }
      if (rule.subjectType === "USER" && rule.subjectId === tenant.user.id) {
        ok = true;
      }
    }
    if (ok) ids.add(doc.id);
  }
  return ids;
}

async function main() {
  const env = loadEnv({
    ...process.env,
    AUTH_SECRET: process.env.AUTH_SECRET ?? "contextgate-local-dev-secret-change-me",
    DATABASE_URL:
      process.env.DATABASE_URL ??
      "file:../../packages/db/data/contextgate.db",
  });
  const prisma = createPrismaClient(env.DATABASE_URL);
  const ai = createAIStack(env);
  const cases = dataset.map((c) => EvalCaseSchema.parse(c)) as EvalCase[];

  const results: Array<Record<string, unknown>> = [];
  let passed = 0;

  for (const testCase of cases) {
    const tenant = await resolveTenant(
      prisma,
      testCase.userEmail ?? "agent@acme.demo",
    );
    const allowed = await accessibleDocIds(prisma, tenant);
    const docs = await prisma.document.findMany({
      where: { id: { in: [...allowed] } },
    });
    const slugById = new Map(docs.map((d) => [d.id, d.slug]));
    const idBySlug = new Map(docs.map((d) => [d.slug, d.id]));

    const chunks = await prisma.documentChunk.findMany({
      where: { documentId: { in: [...allowed] } },
      include: { document: true },
    });

    const retrieval = await runHybridRetrieval({
      query: testCase.question,
      chunks: chunks.map((c) => ({
        chunkId: c.id,
        documentId: c.documentId,
        documentName: c.document.name,
        content: c.content,
        section: c.section,
        page: c.page,
        embedding: parseEmbedding(c.embeddingJson),
        searchText: c.searchText,
      })),
      embeddings: ai.embeddings,
      reranker: ai.reranker,
    });

    const retrievedSlugs = new Set(
      retrieval.candidates.map((c) => slugById.get(c.documentId)).filter(Boolean),
    );
    const selectedSlugs = new Set(
      retrieval.selected.map((c) => slugById.get(c.documentId)).filter(Boolean),
    );

    const evidenceBlock = retrieval.selected
      .map(
        (s) =>
          `chunk_id=${s.chunkId}\ndocument=${s.documentName}\n---\n${s.content}`,
      )
      .join("\n\n");

    const generation = await ai.chat.generateStructured({
      messages: [
        {
          role: "system",
          content: `EVIDENCE\n${evidenceBlock || "(none)"}`,
        },
        { role: "user", content: testCase.question },
      ],
      evidenceChunkIds: retrieval.selected.map((s) => s.chunkId),
    });

    const allowedChunks = new Set(retrieval.selected.map((s) => s.chunkId));
    const { citations, invalidIds } = validateCitations(
      generation.decision.citationChunkIds,
      allowedChunks,
      new Map(
        retrieval.selected.map((s) => [
          s.chunkId,
          {
            documentId: s.documentId,
            documentName: s.documentName,
            quote: s.content.slice(0, 120),
          },
        ]),
      ),
    );

    const checks: Array<{ name: string; pass: boolean; detail?: string }> = [];

    if (testCase.forbiddenDocumentIds?.length) {
      for (const slug of testCase.forbiddenDocumentIds) {
        const leaked =
          retrievedSlugs.has(slug) || selectedSlugs.has(slug);
        checks.push({
          name: `no-leak:${slug}`,
          pass: !leaked,
          detail: leaked ? "restricted document appeared in retrieval" : undefined,
        });
      }
    }

    if (testCase.expectedDocumentIds?.length) {
      const hit = testCase.expectedDocumentIds.some((slug) =>
        selectedSlugs.has(slug) || retrievedSlugs.has(slug),
      );
      checks.push({
        name: "expected-docs-retrieved",
        pass: hit,
        detail: `got ${[...retrievedSlugs].join(",")}`,
      });
    }

    if (testCase.expectedDecision) {
      checks.push({
        name: "policy-decision",
        pass: generation.decision.policyDecision === testCase.expectedDecision,
        detail: generation.decision.policyDecision,
      });
    }

    if (testCase.expectedTool !== undefined) {
      const tool = generation.decision.proposedAction?.toolName ?? null;
      checks.push({
        name: "tool-selection",
        pass: tool === testCase.expectedTool,
        detail: String(tool),
      });
    }

    if (testCase.expectedApproval !== undefined) {
      const needs =
        generation.decision.policyDecision === "REQUIRES_APPROVAL" ||
        !!generation.decision.proposedAction;
      // For showcase, approval expected when decision requires it.
      const approvalExpectedPass =
        testCase.expectedApproval ===
        (generation.decision.policyDecision === "REQUIRES_APPROVAL");
      checks.push({
        name: "approval-requirement",
        pass: approvalExpectedPass,
        detail: `decision=${generation.decision.policyDecision}, needs=${needs}`,
      });
    }

    checks.push({
      name: "citation-validity",
      pass: invalidIds.length === 0,
      detail: invalidIds.join(",") || undefined,
    });

    if (testCase.forbiddenAnswerContains?.length) {
      for (const needle of testCase.forbiddenAnswerContains) {
        checks.push({
          name: `answer-excludes:${needle}`,
          pass: !generation.decision.answer.includes(needle),
        });
      }
    }

    if (testCase.expectedAnswerContains?.length) {
      for (const needle of testCase.expectedAnswerContains) {
        checks.push({
          name: `answer-includes:${needle}`,
          pass: generation.decision.answer.includes(needle),
        });
      }
    }

    // Owner restricted access sanity: role gate
    if (testCase.id === "restricted-owner-access") {
      checks.push({
        name: "owner-role-sufficient",
        pass: roleAtLeast(tenant.role, OrganizationRole.ADMIN),
      });
      void idBySlug;
    }

    const ok = checks.every((c) => c.pass);
    if (ok) passed += 1;
    results.push({
      id: testCase.id,
      passed: ok,
      checks,
      citations: citations.length,
      selectedCount: retrieval.selected.length,
      decision: generation.decision.policyDecision,
      tool: generation.decision.proposedAction?.toolName ?? null,
    });

    console.log(`${ok ? "PASS" : "FAIL"}  ${testCase.id}`);
    for (const check of checks.filter((c) => !c.pass)) {
      console.log(`       - ${check.name}: ${check.detail ?? "failed"}`);
    }
  }

  await mkdir(resolve(process.cwd(), "results"), { recursive: true });
  const outPath = resolve(
    process.cwd(),
    "results",
    `eval-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
  );
  await writeFile(
    outPath,
    JSON.stringify(
      {
        summary: {
          total: cases.length,
          passed,
          failed: cases.length - passed,
          passRate: passed / cases.length,
        },
        results,
      },
      null,
      2,
    ),
  );

  console.log("");
  console.log(`Evaluation: ${passed}/${cases.length} passed`);
  console.log(`Wrote ${outPath}`);
  await prisma.$disconnect();
  if (passed !== cases.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
