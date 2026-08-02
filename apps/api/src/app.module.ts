import { Module } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthService } from "./auth/auth.service";
import { AuthController } from "./auth/auth.controller";
import { JwtAuthMiddleware, TenantMiddleware } from "./auth/auth.middleware";
import { CapabilitiesGuard } from "./common/auth/auth.guards";
import { AuditService } from "./audit/audit.service";
import { MemoryQueueService } from "./queue/memory-queue.service";
import { DocumentPermissionService } from "./documents/document-permission.service";
import { DocumentsService } from "./documents/documents.service";
import { DocumentsController } from "./documents/documents.controller";
import { ToolsService } from "./tools/tools.service";
import { ApprovalsService } from "./approvals/approvals.service";
import { AssistantService } from "./assistant/assistant.service";
import { AssistantController } from "./assistant/assistant.controller";
import { TracesService } from "./traces/traces.service";
import { UsageService } from "./usage/usage.service";
import { WorkspaceController } from "./workspace/workspace.controller";
import { HealthController } from "./health/health.controller";

@Module({
  imports: [PrismaModule],
  controllers: [
    HealthController,
    AuthController,
    DocumentsController,
    AssistantController,
    WorkspaceController,
  ],
  providers: [
    Reflector,
    AuthService,
    JwtAuthMiddleware,
    TenantMiddleware,
    CapabilitiesGuard,
    AuditService,
    MemoryQueueService,
    DocumentPermissionService,
    DocumentsService,
    ToolsService,
    ApprovalsService,
    AssistantService,
    TracesService,
    UsageService,
  ],
})
export class AppModule {}
