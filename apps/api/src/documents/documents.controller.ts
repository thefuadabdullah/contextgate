import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import { Capability } from "@contextgate/shared";
import { JwtAuthMiddleware, TenantMiddleware } from "../auth/auth.middleware";
import { AuthService } from "../auth/auth.service";
import {
  RequireCapabilities,
  CapabilitiesGuard,
} from "../common/auth/auth.guards";
import { DocumentsService } from "./documents.service";
import type { Request } from "express";
import type { TenantContext } from "@contextgate/shared";

type AuthedRequest = Request & {
  user: { id: string; email: string; name: string };
  tenant?: TenantContext;
};

@Controller()
@UseGuards(JwtAuthMiddleware, TenantMiddleware, CapabilitiesGuard)
export class DocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly auth: AuthService,
  ) {}

  private async tenantFromSlugs(
    req: AuthedRequest,
    orgSlug: string,
    workspaceSlug: string,
  ) {
    return (
      req.tenant ??
      (await this.auth.resolveTenant({
        userId: req.user.id,
        orgSlug,
        workspaceSlug,
      }))
    );
  }

  @Get("workspaces/:orgSlug/:workspaceSlug/documents")
  @RequireCapabilities(Capability.DOCUMENT_READ)
  async list(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
  ) {
    const tenant = await this.tenantFromSlugs(req, orgSlug, workspaceSlug);
    return this.documents.list(tenant);
  }

  @Post("workspaces/:orgSlug/:workspaceSlug/documents")
  @RequireCapabilities(Capability.DOCUMENT_UPLOAD)
  @UseInterceptors(
    FileInterceptor("file", {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async upload(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException({
        code: "FILE_REQUIRED",
        message: "file is required",
      });
    }
    const tenant = await this.tenantFromSlugs(req, orgSlug, workspaceSlug);
    return this.documents.upload(tenant, {
      originalname: file.originalname,
      mimetype: file.mimetype,
      buffer: file.buffer,
      size: file.size,
    });
  }

  @Get("documents/:orgSlug/:workspaceSlug/:documentId")
  @RequireCapabilities(Capability.DOCUMENT_READ)
  async get(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("documentId") documentId: string,
  ) {
    const tenant = await this.tenantFromSlugs(req, orgSlug, workspaceSlug);
    return this.documents.get(tenant, documentId);
  }

  @Put("documents/:orgSlug/:workspaceSlug/:documentId/access")
  @RequireCapabilities(Capability.DOCUMENT_MANAGE)
  async access(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("documentId") documentId: string,
    @Body()
    body: {
      rules: Array<{ subjectType: string; subjectId?: string; role?: string }>;
    },
  ) {
    const tenant = await this.tenantFromSlugs(req, orgSlug, workspaceSlug);
    return this.documents.updateAccess(tenant, documentId, body.rules ?? []);
  }

  @Delete("documents/:orgSlug/:workspaceSlug/:documentId")
  @RequireCapabilities(Capability.DOCUMENT_MANAGE)
  async archive(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("documentId") documentId: string,
  ) {
    const tenant = await this.tenantFromSlugs(req, orgSlug, workspaceSlug);
    return this.documents.archive(tenant, documentId);
  }
}
