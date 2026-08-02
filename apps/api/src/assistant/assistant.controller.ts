import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { Capability, type TenantContext } from "@contextgate/shared";
import { JwtAuthMiddleware, TenantMiddleware } from "../auth/auth.middleware";
import { AuthService } from "../auth/auth.service";
import {
  CapabilitiesGuard,
  RequireCapabilities,
} from "../common/auth/auth.guards";
import { AssistantService } from "./assistant.service";

type AuthedRequest = Request & {
  user: { id: string; email: string; name: string };
  tenant?: TenantContext;
};

@Controller()
@UseGuards(JwtAuthMiddleware, TenantMiddleware, CapabilitiesGuard)
export class AssistantController {
  constructor(
    private readonly assistant: AssistantService,
    private readonly auth: AuthService,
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

  @Get("workspaces/:orgSlug/:workspaceSlug/conversations")
  @RequireCapabilities(Capability.ASSISTANT_QUERY)
  async list(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    return this.assistant.listConversations(tenant);
  }

  @Post("workspaces/:orgSlug/:workspaceSlug/conversations")
  @RequireCapabilities(Capability.ASSISTANT_QUERY)
  async create(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Body() body: { title?: string },
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    return this.assistant.createConversation(tenant, body.title);
  }

  @Get("conversations/:orgSlug/:workspaceSlug/:conversationId")
  @RequireCapabilities(Capability.ASSISTANT_QUERY)
  async get(
    @Req() req: AuthedRequest,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("conversationId") conversationId: string,
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    return this.assistant.getConversation(tenant, conversationId);
  }

  @Post("conversations/:orgSlug/:workspaceSlug/:conversationId/messages")
  @RequireCapabilities(Capability.ASSISTANT_QUERY)
  async ask(
    @Req() req: AuthedRequest,
    @Res() res: Response,
    @Param("orgSlug") orgSlug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("conversationId") conversationId: string,
    @Body() body: { content: string },
  ) {
    const tenant = await this.tenant(req, orgSlug, workspaceSlug);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    for await (const event of this.assistant.ask(
      tenant,
      conversationId,
      body.content,
    )) {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }
    res.write("data: {\"type\":\"done\"}\n\n");
    res.end();
  }
}
