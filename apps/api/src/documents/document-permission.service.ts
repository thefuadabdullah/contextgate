import { Injectable } from "@nestjs/common";
import {
  OrganizationRole,
  roleAtLeast,
  type OrganizationRole as Role,
  type TenantContext,
} from "@contextgate/shared";
import { PrismaService } from "../prisma/prisma.module";

@Injectable()
export class DocumentPermissionService {
  constructor(private readonly prisma: PrismaService) {}

  async getAccessibleDocumentIds(tenant: TenantContext): Promise<Set<string>> {
    const docs = await this.prisma.client.document.findMany({
      where: {
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
        status: { in: ["READY", "PROCESSING", "UPLOADED"] },
      },
      include: { accessRules: true },
    });

    const allowed = new Set<string>();
    for (const doc of docs) {
      if (this.canAccessRules(tenant, doc.accessRules)) {
        allowed.add(doc.id);
      }
    }
    return allowed;
  }

  canAccessRules(
    tenant: TenantContext,
    rules: Array<{
      subjectType: string;
      subjectId: string | null;
      role: string | null;
    }>,
  ): boolean {
    if (rules.length === 0) {
      // Default: workspace members can read.
      return true;
    }

    for (const rule of rules) {
      if (rule.subjectType === "ORGANIZATION") {
        if (
          !rule.subjectId ||
          rule.subjectId === tenant.organizationId
        ) {
          return true;
        }
      }
      if (rule.subjectType === "WORKSPACE") {
        if (!rule.subjectId || rule.subjectId === tenant.workspaceId) {
          return true;
        }
      }
      if (rule.subjectType === "USER" && rule.subjectId === tenant.user.id) {
        return true;
      }
      if (rule.subjectType === "ROLE" && rule.role) {
        const required = rule.role as Role;
        if (
          Object.values(OrganizationRole).includes(required) &&
          roleAtLeast(tenant.role, required)
        ) {
          return true;
        }
      }
    }
    return false;
  }

  async assertCanReadDocument(tenant: TenantContext, documentId: string) {
    const doc = await this.prisma.client.document.findFirst({
      where: {
        id: documentId,
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
      },
      include: { accessRules: true },
    });
    if (!doc) return null;
    if (!this.canAccessRules(tenant, doc.accessRules)) return null;
    return doc;
  }
}
