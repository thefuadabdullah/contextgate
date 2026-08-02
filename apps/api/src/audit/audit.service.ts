import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.module";

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: {
    organizationId: string;
    workspaceId?: string;
    actorUserId?: string;
    eventType: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
    userAgent?: string;
  }) {
    return this.prisma.client.auditLog.create({
      data: {
        organizationId: input.organizationId,
        workspaceId: input.workspaceId,
        actorUserId: input.actorUserId,
        eventType: input.eventType,
        entityType: input.entityType,
        entityId: input.entityId,
        metadataJson: JSON.stringify(input.metadata ?? {}),
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      },
    });
  }

  async list(organizationId: string, workspaceId?: string, take = 50) {
    return this.prisma.client.auditLog.findMany({
      where: {
        organizationId,
        ...(workspaceId ? { workspaceId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take,
      include: { actor: { select: { id: true, email: true, name: true } } },
    });
  }
}
