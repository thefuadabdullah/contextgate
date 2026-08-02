import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  evaluateApprovalRules,
  OrganizationRole,
  roleAtLeast,
  type MatchedApprovalRule,
  type OrganizationRole as Role,
  type TenantContext,
  type ApprovalSnapshot,
} from "@contextgate/shared";
import { PrismaService } from "../prisma/prisma.module";
import { AuditService } from "../audit/audit.service";
import { ToolsService } from "../tools/tools.service";

export type { MatchedApprovalRule };

@Injectable()
export class ApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tools: ToolsService,
  ) {}

  evaluateRules(input: {
    organizationId: string;
    workspaceId: string;
    toolName: string;
    args: Record<string, unknown>;
    rules: Array<{
      id: string;
      name: string;
      toolName: string;
      minAmount: number | null;
      maxAmount: number | null;
      requiredRole: string;
      priority: number;
      enabled: boolean;
    }>;
  }): MatchedApprovalRule | null {
    void input.organizationId;
    void input.workspaceId;
    return evaluateApprovalRules({
      toolName: input.toolName,
      args: input.args,
      rules: input.rules,
    });
  }

  async createRequest(input: {
    tenant: TenantContext;
    runId: string;
    toolName: string;
    args: Record<string, unknown>;
    snapshot: ApprovalSnapshot;
    matchedRule: MatchedApprovalRule;
  }) {
    const idempotencyKey = this.tools.buildIdempotencyKey({
      organizationId: input.tenant.organizationId,
      approvalRequestId: `pending-${input.runId}`,
      toolName: input.toolName,
    });

    // Stable key once we have the request id — create then update key.
    const provisionalKey = `contextgate:${input.tenant.organizationId}:run:${input.runId}:${input.toolName}`;

    const request = await this.prisma.client.approvalRequest.create({
      data: {
        organizationId: input.tenant.organizationId,
        workspaceId: input.tenant.workspaceId,
        runId: input.runId,
        requesterId: input.tenant.user.id,
        toolName: input.toolName,
        argumentsJson: JSON.stringify(input.args),
        snapshotJson: JSON.stringify(input.snapshot),
        status: "PENDING",
        requiredRole: input.matchedRule.requiredRole,
        riskLevel: input.snapshot.riskLevel,
        approvalRuleId: input.matchedRule.id,
        idempotencyKey: provisionalKey,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const finalKey = this.tools.buildIdempotencyKey({
      organizationId: input.tenant.organizationId,
      approvalRequestId: request.id,
      toolName: input.toolName,
    });

    const updated = await this.prisma.client.approvalRequest.update({
      where: { id: request.id },
      data: { idempotencyKey: finalKey },
    });

    await this.audit.record({
      organizationId: input.tenant.organizationId,
      workspaceId: input.tenant.workspaceId,
      actorUserId: input.tenant.user.id,
      eventType: "approval.requested",
      entityType: "ApprovalRequest",
      entityId: request.id,
      metadata: {
        toolName: input.toolName,
        requiredRole: input.matchedRule.requiredRole,
        rule: input.matchedRule.name,
      },
    });

    void idempotencyKey;
    return updated;
  }

  async list(tenant: TenantContext, status?: string) {
    return this.prisma.client.approvalRequest.findMany({
      where: {
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
        ...(status ? { status } : {}),
      },
      include: {
        requester: { select: { id: true, email: true, name: true } },
        decisions: {
          include: {
            decidedBy: { select: { id: true, email: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
        },
        approvalRule: true,
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    });
  }

  async get(tenant: TenantContext, approvalId: string) {
    const approval = await this.prisma.client.approvalRequest.findFirst({
      where: {
        id: approvalId,
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
      },
      include: {
        requester: { select: { id: true, email: true, name: true } },
        decisions: {
          include: {
            decidedBy: { select: { id: true, email: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
        },
        approvalRule: true,
        executions: true,
        run: true,
      },
    });
    if (!approval) {
      throw new NotFoundException({
        code: "APPROVAL_NOT_FOUND",
        message: "Approval request not found",
      });
    }
    return {
      ...approval,
      arguments: JSON.parse(approval.argumentsJson) as Record<string, unknown>,
      snapshot: JSON.parse(approval.snapshotJson) as ApprovalSnapshot,
    };
  }

  assertCanDecide(tenant: TenantContext, requiredRole: string) {
    const required = requiredRole as Role;
    if (!Object.values(OrganizationRole).includes(required)) {
      throw new ForbiddenException({
        code: "INVALID_REQUIRED_ROLE",
        message: "Approval rule has an invalid required role",
      });
    }
    if (!roleAtLeast(tenant.role, required)) {
      throw new ForbiddenException({
        code: "APPROVAL_PERMISSION_DENIED",
        message: `This approval requires ${required} role or higher`,
      });
    }
  }

  async approve(
    tenant: TenantContext,
    approvalId: string,
    comment?: string,
  ) {
    return this.decide(tenant, approvalId, "APPROVED", comment);
  }

  async reject(
    tenant: TenantContext,
    approvalId: string,
    comment?: string,
  ) {
    return this.decide(tenant, approvalId, "REJECTED", comment);
  }

  private async decide(
    tenant: TenantContext,
    approvalId: string,
    decision: "APPROVED" | "REJECTED",
    comment?: string,
  ) {
    const approval = await this.prisma.client.approvalRequest.findFirst({
      where: {
        id: approvalId,
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
      },
    });
    if (!approval) {
      throw new NotFoundException({
        code: "APPROVAL_NOT_FOUND",
        message: "Approval request not found",
      });
    }
    if (approval.status !== "PENDING") {
      throw new ConflictException({
        code: "APPROVAL_NOT_PENDING",
        message: `Approval is already ${approval.status}`,
      });
    }
    if (approval.expiresAt.getTime() < Date.now()) {
      await this.prisma.client.approvalRequest.update({
        where: { id: approval.id },
        data: { status: "EXPIRED" },
      });
      throw new BadRequestException({
        code: "APPROVAL_EXPIRED",
        message: "Approval request has expired",
      });
    }

    this.assertCanDecide(tenant, approval.requiredRole);

    // Transactional state transition — only one winner for concurrent approvers.
    const transitioned = await this.prisma.client.$transaction(async (tx) => {
      const current = await tx.approvalRequest.findUnique({
        where: { id: approval.id },
      });
      if (!current || current.status !== "PENDING") {
        throw new ConflictException({
          code: "APPROVAL_RACE",
          message: "Approval was already decided",
        });
      }
      const updated = await tx.approvalRequest.update({
        where: { id: approval.id },
        data: { status: decision },
      });
      await tx.approvalDecision.create({
        data: {
          approvalRequestId: approval.id,
          decidedById: tenant.user.id,
          decision,
          comment,
        },
      });
      return updated;
    });

    await this.audit.record({
      organizationId: tenant.organizationId,
      workspaceId: tenant.workspaceId,
      actorUserId: tenant.user.id,
      eventType:
        decision === "APPROVED" ? "approval.approved" : "approval.rejected",
      entityType: "ApprovalRequest",
      entityId: approval.id,
      metadata: { comment },
    });

    if (decision === "REJECTED") {
      await this.prisma.client.aIRun.update({
        where: { id: approval.runId },
        data: { status: "REJECTED", completedAt: new Date() },
      });
      return this.get(tenant, approvalId);
    }

    // Execute tool exactly once using approval idempotency key.
    try {
      await this.prisma.client.aIRun.update({
        where: { id: approval.runId },
        data: { status: "EXECUTING" },
      });

      const args = JSON.parse(approval.argumentsJson) as Record<string, unknown>;
      const { result } = await this.tools.execute({
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
        userId: tenant.user.id,
        runId: approval.runId,
        approvalRequestId: approval.id,
        toolName: approval.toolName,
        args,
        idempotencyKey: approval.idempotencyKey,
      });

      await this.prisma.client.approvalRequest.update({
        where: { id: approval.id },
        data: { status: "EXECUTED" },
      });
      await this.prisma.client.aIRun.update({
        where: { id: approval.runId },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
        },
      });

      const seq = await this.prisma.client.traceEvent.count({
        where: { runId: approval.runId },
      });
      await this.prisma.client.traceEvent.create({
        data: {
          runId: approval.runId,
          sequence: seq + 1,
          stage: "APPROVAL_DECIDED",
          status: "ok",
          summary: `Approved by ${tenant.user.email}`,
          metadataJson: JSON.stringify({ comment, decision }),
          completedAt: new Date(),
        },
      });
      await this.prisma.client.traceEvent.create({
        data: {
          runId: approval.runId,
          sequence: seq + 2,
          stage: "TOOL_EXECUTION_COMPLETED",
          status: "ok",
          summary: `${approval.toolName} executed successfully`,
          metadataJson: JSON.stringify({ result }),
          completedAt: new Date(),
        },
      });

      void transitioned;
      return this.get(tenant, approvalId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Execution failed";
      await this.prisma.client.approvalRequest.update({
        where: { id: approval.id },
        data: { status: "EXECUTION_FAILED" },
      });
      await this.prisma.client.aIRun.update({
        where: { id: approval.runId },
        data: {
          status: "FAILED",
          errorMessage: message,
          completedAt: new Date(),
        },
      });
      throw err;
    }
  }
}
