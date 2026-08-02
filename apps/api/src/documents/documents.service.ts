import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { randomUUID } from "node:crypto";
import {
  chunkText,
  createAIStack,
} from "@contextgate/ai";
import { loadEnv } from "@contextgate/config";
import type { TenantContext } from "@contextgate/shared";
import { PrismaService } from "../prisma/prisma.module";
import { AuditService } from "../audit/audit.service";
import { DocumentPermissionService } from "./document-permission.service";
import { MemoryQueueService } from "../queue/memory-queue.service";

const ALLOWED_EXT = new Set([".md", ".txt", ".pdf", ".markdown"]);

@Injectable()
export class DocumentsService implements OnModuleInit {
  private readonly storagePath: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly permissions: DocumentPermissionService,
    private readonly queue: MemoryQueueService,
  ) {
    const env = loadEnv(process.env);
    this.storagePath = env.STORAGE_LOCAL_PATH;
  }

  onModuleInit() {
    this.queue.register("ingest-document", async (payload) => {
      await this.ingestDocument(
        String(payload.documentId),
        String(payload.jobId),
      );
    });
  }

  async list(tenant: TenantContext) {
    const docs = await this.prisma.client.document.findMany({
      where: {
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
        status: { not: "ARCHIVED" },
      },
      include: {
        uploadedBy: { select: { id: true, email: true, name: true } },
        accessRules: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return docs.filter((d) =>
      this.permissions.canAccessRules(tenant, d.accessRules),
    );
  }

  async get(tenant: TenantContext, documentId: string) {
    const doc = await this.permissions.assertCanReadDocument(
      tenant,
      documentId,
    );
    if (!doc) {
      throw new NotFoundException({
        code: "DOCUMENT_NOT_FOUND",
        message: "Document not found or access denied",
      });
    }
    const chunks = await this.prisma.client.documentChunk.findMany({
      where: { documentId },
      orderBy: { chunkIndex: "asc" },
      select: {
        id: true,
        chunkIndex: true,
        content: true,
        tokenCount: true,
        page: true,
        section: true,
        createdAt: true,
      },
    });
    return { ...doc, chunks };
  }

  async upload(
    tenant: TenantContext,
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number },
    access?: { subjectType: string; role?: string },
  ) {
    const ext = extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) {
      throw new BadRequestException({
        code: "UNSUPPORTED_FILE_TYPE",
        message: "Supported types: PDF, Markdown, TXT",
      });
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new BadRequestException({
        code: "FILE_TOO_LARGE",
        message: "Maximum upload size is 5MB",
      });
    }

    await mkdir(this.storagePath, { recursive: true });
    const storageKey = `${tenant.organizationId}/${tenant.workspaceId}/${randomUUID()}${ext}`;
    const fullPath = join(this.storagePath, storageKey);
    await mkdir(join(this.storagePath, tenant.organizationId, tenant.workspaceId), {
      recursive: true,
    });
    await writeFile(fullPath, file.buffer);

    const baseName = file.originalname.replace(/\.[^.]+$/, "");
    const slug =
      baseName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "document";

    const doc = await this.prisma.client.document.create({
      data: {
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
        name: baseName,
        slug: `${slug}-${Date.now()}`,
        mimeType: file.mimetype || "application/octet-stream",
        fileName: file.originalname,
        storageKey,
        sizeBytes: file.size,
        status: "UPLOADED",
        uploadedById: tenant.user.id,
        accessRules: {
          create: {
            subjectType: access?.subjectType ?? "WORKSPACE",
            subjectId:
              access?.subjectType === "ORGANIZATION"
                ? tenant.organizationId
                : tenant.workspaceId,
            role: access?.role,
          },
        },
      },
    });

    const job = await this.prisma.client.ingestionJob.create({
      data: { documentId: doc.id, status: "QUEUED" },
    });

    await this.audit.record({
      organizationId: tenant.organizationId,
      workspaceId: tenant.workspaceId,
      actorUserId: tenant.user.id,
      eventType: "document.uploaded",
      entityType: "Document",
      entityId: doc.id,
      metadata: { fileName: file.originalname, size: file.size },
    });

    this.queue.enqueue("ingest-document", { documentId: doc.id, jobId: job.id });

    return doc;
  }

  async updateAccess(
    tenant: TenantContext,
    documentId: string,
    rules: Array<{ subjectType: string; subjectId?: string; role?: string }>,
  ) {
    const doc = await this.prisma.client.document.findFirst({
      where: {
        id: documentId,
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
      },
    });
    if (!doc) {
      throw new NotFoundException({
        code: "DOCUMENT_NOT_FOUND",
        message: "Document not found",
      });
    }

    await this.prisma.client.documentAccessRule.deleteMany({ where: { documentId } });
    await this.prisma.client.documentAccessRule.createMany({
      data: rules.map((r) => ({
        documentId,
        subjectType: r.subjectType,
        subjectId: r.subjectId,
        role: r.role,
      })),
    });

    await this.audit.record({
      organizationId: tenant.organizationId,
      workspaceId: tenant.workspaceId,
      actorUserId: tenant.user.id,
      eventType: "document.permission_changed",
      entityType: "Document",
      entityId: documentId,
      metadata: { rules },
    });

    return this.get(tenant, documentId);
  }

  async archive(tenant: TenantContext, documentId: string) {
    const doc = await this.prisma.client.document.findFirst({
      where: {
        id: documentId,
        organizationId: tenant.organizationId,
        workspaceId: tenant.workspaceId,
      },
    });
    if (!doc) {
      throw new NotFoundException({
        code: "DOCUMENT_NOT_FOUND",
        message: "Document not found",
      });
    }
    const updated = await this.prisma.client.document.update({
      where: { id: documentId },
      data: { status: "ARCHIVED" },
    });
    await this.audit.record({
      organizationId: tenant.organizationId,
      workspaceId: tenant.workspaceId,
      actorUserId: tenant.user.id,
      eventType: "document.archived",
      entityType: "Document",
      entityId: documentId,
    });
    return updated;
  }

  async ingestDocument(documentId: string, jobId: string) {
    const env = loadEnv(process.env);
    const ai = createAIStack(env);
    const doc = await this.prisma.client.document.findUnique({
      where: { id: documentId },
    });
    if (!doc) return;

    await this.prisma.client.ingestionJob.update({
      where: { id: jobId },
      data: {
        status: "PROCESSING",
        attempts: { increment: 1 },
        startedAt: new Date(),
      },
    });
    await this.prisma.client.document.update({
      where: { id: documentId },
      data: { status: "PROCESSING", errorMessage: null },
    });

    try {
      const fullPath = join(this.storagePath, doc.storageKey);
      const raw = await readFile(fullPath);
      let text: string;
      if (doc.mimeType.includes("pdf") || doc.fileName.toLowerCase().endsWith(".pdf")) {
        // Portfolio MVP: treat PDF as utf8 extract when possible; binary PDFs get a clear failure.
        text = raw.toString("utf8").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, " ");
        if (text.trim().length < 40) {
          throw new Error(
            "PDF text extraction produced insufficient text. Upload Markdown/TXT for demo ingestion.",
          );
        }
      } else {
        text = raw.toString("utf8");
      }

      const chunks = chunkText(text);
      const embedded = await ai.embeddings.embedDocuments(
        chunks.map((c) => c.content),
      );

      await this.prisma.client.documentChunk.deleteMany({ where: { documentId } });
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i]!;
        const embedding = embedded.embeddings[i] ?? [];
        await this.prisma.client.documentChunk.create({
          data: {
            documentId,
            organizationId: doc.organizationId,
            workspaceId: doc.workspaceId,
            chunkIndex: chunk.index,
            content: chunk.content,
            tokenCount: chunk.tokenCount,
            section: chunk.content
              .split("\n")
              .find((l) => l.startsWith("#"))
              ?.replace(/^#+\s*/, ""),
            embeddingJson: JSON.stringify(embedding),
            searchText: chunk.content.toLowerCase(),
            metadataJson: JSON.stringify({ ingestedAt: new Date().toISOString() }),
          },
        });
      }

      await this.prisma.client.document.update({
        where: { id: documentId },
        data: { status: "READY", chunkCount: chunks.length },
      });
      await this.prisma.client.ingestionJob.update({
        where: { id: jobId },
        data: { status: "COMPLETED", completedAt: new Date() },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Ingestion failed";
      await this.prisma.client.document.update({
        where: { id: documentId },
        data: { status: "FAILED", errorMessage: message },
      });
      await this.prisma.client.ingestionJob.update({
        where: { id: jobId },
        data: { status: "FAILED", error: message, completedAt: new Date() },
      });
    }
  }
}
