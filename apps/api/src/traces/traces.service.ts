import { Injectable, NotFoundException } from "@nestjs/common";
import {
  Capability,
  hasCapability,
  type TenantContext,
  type TraceView,
} from "@contextgate/shared";
import { PrismaService } from "../prisma/prisma.module";

@Injectable()
export class TracesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenant: TenantContext, take = 50) {
    const where = {
      organizationId: tenant.organizationId,
      workspaceId: tenant.workspaceId,
      ...(hasCapability(tenant.role, Capability.TRACE_READ_ALL)
        ? {}
        : { userId: tenant.user.id }),
    };
    return this.prisma.client.aIRun.findMany({
      where,
      orderBy: { startedAt: "desc" },
      take,
      include: {
        user: { select: { id: true, email: true, name: true } },
        approvalRequests: {
          select: { id: true, status: true, toolName: true },
        },
      },
    });
  }

  async get(tenant: TenantContext, runId: string): Promise<TraceView> {
    const run = await this.prisma.client.aIRun.findFirst({
      where: {
        id: runId,
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
      },
      include: {
        user: true,
        events: { orderBy: { sequence: "asc" } },
        retrievalResults: {
          include: {
            chunk: true,
            document: true,
          },
          orderBy: { rank: "asc" },
        },
        citations: true,
        approvalRequests: {
          include: {
            decisions: {
              include: {
                decidedBy: { select: { email: true, name: true } },
              },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        toolExecutions: { orderBy: { startedAt: "desc" }, take: 1 },
        usageRecords: true,
      },
    });

    if (!run) {
      throw new NotFoundException({
        code: "TRACE_NOT_FOUND",
        message: "Trace not found",
      });
    }

    if (
      run.userId !== tenant.user.id &&
      !hasCapability(tenant.role, Capability.TRACE_READ_ALL)
    ) {
      throw new NotFoundException({
        code: "TRACE_NOT_FOUND",
        message: "Trace not found",
      });
    }

    const decision = run.decisionJson
      ? (JSON.parse(run.decisionJson) as TraceView["decision"])
      : null;
    const approval = run.approvalRequests[0];
    const execution = run.toolExecutions[0];
    const totalTokens = run.usageRecords.reduce((s, u) => s + u.totalTokens, 0);
    const estimatedCostUsd = run.usageRecords.reduce(
      (s, u) => s + u.estimatedCostUsd,
      0,
    );
    return {
      id: run.id,
      status: run.status as TraceView["status"],
      queryType: (run.queryType as TraceView["queryType"]) ?? null,
      question: run.question,
      userEmail: run.user.email,
      model: run.model,
      startedAt: run.startedAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
      durationMs: run.durationMs,
      totalTokens,
      estimatedCostUsd: Number(estimatedCostUsd.toFixed(6)),
      events: run.events.map((e) => ({
        id: e.id,
        sequence: e.sequence,
        stage: e.stage,
        status: e.status,
        summary: e.summary,
        metadata: JSON.parse(e.metadataJson) as Record<string, unknown>,
        startedAt: e.startedAt.toISOString(),
        completedAt: e.completedAt?.toISOString() ?? null,
        durationMs: e.durationMs,
      })),
      retrieval: run.retrievalResults.map((r) => ({
        chunkId: r.chunkId,
        documentId: r.documentId,
        documentName: r.document.name,
        content: r.chunk.content,
        section: r.chunk.section ?? undefined,
        page: r.chunk.page ?? undefined,
        vectorScore: r.vectorScore,
        keywordScore: r.keywordScore,
        fusedScore: r.fusedScore,
        rerankerScore: r.rerankerScore ?? undefined,
        rank: r.rank,
        selected: r.selected,
        // extra for UI citation badge via selected + citations list
      })),
      decision,
      citations: run.citations.map((c) => ({
        documentId: c.documentId,
        documentName: c.documentName,
        chunkId: c.chunkId,
        page: c.page ?? undefined,
        section: c.section ?? undefined,
        quote: c.quote ?? undefined,
      })),
      approval: approval
        ? {
            id: approval.id,
            status: approval.status as TraceView["approval"] extends null
              ? never
              : NonNullable<TraceView["approval"]>["status"],
            requiredRole: approval.requiredRole,
            decidedByEmail: approval.decisions[0]?.decidedBy.email,
            comment: approval.decisions[0]?.comment ?? undefined,
            decidedAt: approval.decisions[0]?.createdAt.toISOString(),
          }
        : null,
      execution: execution
        ? {
            toolName: execution.toolName,
            status: execution.status,
            result: execution.resultJson
              ? (JSON.parse(execution.resultJson) as Record<string, unknown>)
              : null,
            idempotencyKey: execution.idempotencyKey,
          }
        : null,
    };
  }
}
