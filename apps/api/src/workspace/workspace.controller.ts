import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { Capability, type TenantContext } from "@contextgate/shared";
import { JwtAuthMiddleware, TenantMiddleware } from "../auth/auth.middleware";
import { AuthService } from "../auth/auth.service";
import {
  CapabilitiesGuard,
  RequireCapabilities,
} from "../common/auth/auth.guards";
import { ApprovalsService } from "../approvals/approvals.service";
import { TracesService } from "../traces/traces.service";
import { UsageService } from "../usage/usage.service";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.module";

type AuthedRequest = Request & {
  user: { id: string; email: string; name: string };
  tenant?: TenantContext;
};

@Controller()
@UseGuards(JwtAuthMiddleware, TenantMiddleware, CapabilitiesGuard)
export class WorkspaceController {
  constructor(
    private readonly auth: AuthService,
    private readonly approvals: ApprovalsService,
    private readonly traces: TracesService,
    private readonly usageService: UsageService,
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
  ) {}

  private tenant(req: AuthedRequest, orgSlug: string, workspaceSlug: string) {
    return (
      req.tenant ??
      this.auth.resolveTenant({
        userId: req.user.id,
        orgSlug,
        workspaceSlug,
      })
    );
  }

  @Get("workspaces/:orgSlug/:workspaceSlug")
  async workspace(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    return tenant;
  }

  @Get("organizations/:orgSlug/members")
  async members(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
  ) {
    const org = await this.prisma.client.organization.findUnique({
      where: { slug: orgSlug },
    });
    if (!org) return [];
    const membership = await this.prisma.client.organizationMembership.findUnique({
      where: {
        organizationId_userId: { organizationId: org.id, userId: req.user.id },
      },
    });
    if (!membership) return [];
    return this.prisma.client.organizationMembership.findMany({
      where: { organizationId: org.id },
      include: { user: { select: { id: true, email: true, name: true } } },
      orderBy: { createdAt: "asc" },
    });
  }

  @Get("workspaces/:orgSlug/:workspaceSlug/approvals")
  async listApprovals(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Query("status") status?: string,
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    const canReview = tenant.capabilities.includes(Capability.APPROVAL_REVIEW);
    const canRequest = tenant.capabilities.includes(Capability.ACTION_REQUEST);
    const canAudit = tenant.capabilities.includes(Capability.AUDIT_READ);
    if (!canReview && !canRequest && !canAudit) {
      return [];
    }
    const all = await this.approvals.list(tenant, status);
    if (canReview || canAudit) return all;
    return all.filter((a) => a.requesterId === tenant.user.id);
  }

  @Get("approvals/:orgSlug/:workspaceSlug/:approvalId")
  async getApproval(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("approvalId") approvalId: string,
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    return this.approvals.get(tenant, approvalId);
  }

  @Post("approvals/:orgSlug/:workspaceSlug/:approvalId/approve")
  @RequireCapabilities(Capability.APPROVAL_REVIEW)
  async approve(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("approvalId") approvalId: string,
    @Body() body: { comment?: string },
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    return this.approvals.approve(tenant, approvalId, body.comment);
  }

  @Post("approvals/:orgSlug/:workspaceSlug/:approvalId/reject")
  @RequireCapabilities(Capability.APPROVAL_REVIEW)
  async reject(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("approvalId") approvalId: string,
    @Body() body: { comment?: string },
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    return this.approvals.reject(tenant, approvalId, body.comment);
  }

  @Get("workspaces/:orgSlug/:workspaceSlug/traces")
  @RequireCapabilities(Capability.TRACE_READ_OWN)
  async listTraces(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    return this.traces.list(tenant);
  }

  @Get("traces/:orgSlug/:workspaceSlug/:traceId")
  @RequireCapabilities(Capability.TRACE_READ_OWN)
  async getTrace(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("traceId") traceId: string,
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    return this.traces.get(tenant, traceId);
  }

  @Get("workspaces/:orgSlug/:workspaceSlug/usage")
  @RequireCapabilities(Capability.USAGE_READ)
  async usage(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    return this.usageService.summarize(tenant);
  }

  @Get("workspaces/:orgSlug/:workspaceSlug/audit")
  @RequireCapabilities(Capability.AUDIT_READ)
  async auditLogs(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    return this.audit.list(tenant.organizationId, tenant.workspaceId);
  }
}
