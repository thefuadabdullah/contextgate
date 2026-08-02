import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  CreateSupportEscalationArgsSchema,
  IssueAccountCreditArgsSchema,
  RefundPaymentArgsSchema,
  TOOL_NAMES,
  type RiskLevel,
} from "@contextgate/shared";
import { PrismaService } from "../prisma/prisma.module";
import { AuditService } from "../audit/audit.service";

export type ToolDefinition = {
  name: string;
  description: string;
  riskLevel: RiskLevel;
  validate: (args: unknown) => Record<string, unknown>;
};

@Injectable()
export class ToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  listDefinitions(): ToolDefinition[] {
    return [
      {
        name: TOOL_NAMES.refundPayment,
        description: "Simulate a customer payment refund",
        riskLevel: "HIGH",
        validate: (args) => RefundPaymentArgsSchema.parse(args),
      },
      {
        name: TOOL_NAMES.issueAccountCredit,
        description: "Issue a goodwill account credit",
        riskLevel: "MEDIUM",
        validate: (args) => IssueAccountCreditArgsSchema.parse(args),
      },
      {
        name: TOOL_NAMES.createSupportEscalation,
        description: "Create a support escalation ticket",
        riskLevel: "LOW",
        validate: (args) => CreateSupportEscalationArgsSchema.parse(args),
      },
    ];
  }

  getDefinition(name: string): ToolDefinition {
    const def = this.listDefinitions().find((t) => t.name === name);
    if (!def) {
      throw new BadRequestException({
        code: "UNKNOWN_TOOL",
        message: `Tool "${name}" is not registered`,
      });
    }
    return def;
  }

  validateArgs(toolName: string, args: unknown): Record<string, unknown> {
    const def = this.getDefinition(toolName);
    try {
      return def.validate(args);
    } catch (err) {
      throw new BadRequestException({
        code: "INVALID_TOOL_ARGUMENTS",
        message: "Tool arguments failed schema validation",
        details: err instanceof Error ? err.message : err,
      });
    }
  }

  buildIdempotencyKey(input: {
    organizationId: string;
    approvalRequestId?: string;
    toolName: string;
    deterministicSuffix?: string;
  }): string {
    if (input.approvalRequestId) {
      return `contextgate:${input.organizationId}:${input.approvalRequestId}:${input.toolName}`;
    }
    return `contextgate:${input.organizationId}:${input.toolName}:${input.deterministicSuffix ?? "adhoc"}`;
  }

  async execute(input: {
    organizationId: string;
    workspaceId: string;
    userId: string;
    runId?: string;
    approvalRequestId?: string;
    toolName: string;
    args: Record<string, unknown>;
    idempotencyKey: string;
  }) {
    const existing = await this.prisma.client.toolExecution.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing?.status === "SUCCEEDED") {
      return {
        reused: true,
        execution: existing,
        result: JSON.parse(existing.resultJson ?? "{}") as Record<string, unknown>,
      };
    }

    const validated = this.validateArgs(input.toolName, input.args);

    const execution = await this.prisma.client.toolExecution.create({
      data: {
        organizationId: input.organizationId,
        workspaceId: input.workspaceId,
        runId: input.runId,
        approvalRequestId: input.approvalRequestId,
        userId: input.userId,
        toolName: input.toolName,
        argumentsJson: JSON.stringify(validated),
        status: "RUNNING",
        idempotencyKey: input.idempotencyKey,
      },
    });

    await this.audit.record({
      organizationId: input.organizationId,
      workspaceId: input.workspaceId,
      actorUserId: input.userId,
      eventType: "tool.execution_started",
      entityType: "ToolExecution",
      entityId: execution.id,
      metadata: { toolName: input.toolName },
    });

    try {
      const result = await this.dispatch(input.toolName, validated, input);
      const updated = await this.prisma.client.toolExecution.update({
        where: { id: execution.id },
        data: {
          status: "SUCCEEDED",
          resultJson: JSON.stringify(result),
          completedAt: new Date(),
        },
      });
      await this.audit.record({
        organizationId: input.organizationId,
        workspaceId: input.workspaceId,
        actorUserId: input.userId,
        eventType: "tool.execution_succeeded",
        entityType: "ToolExecution",
        entityId: execution.id,
        metadata: { toolName: input.toolName, result },
      });
      return { reused: false, execution: updated, result };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Tool execution failed";
      await this.prisma.client.toolExecution.update({
        where: { id: execution.id },
        data: {
          status: "FAILED",
          errorMessage: message,
          completedAt: new Date(),
        },
      });
      await this.audit.record({
        organizationId: input.organizationId,
        workspaceId: input.workspaceId,
        actorUserId: input.userId,
        eventType: "tool.execution_failed",
        entityType: "ToolExecution",
        entityId: execution.id,
        metadata: { toolName: input.toolName, error: message },
      });
      throw err;
    }
  }

  private async dispatch(
    toolName: string,
    args: Record<string, unknown>,
    ctx: { organizationId: string; workspaceId: string; idempotencyKey: string },
  ): Promise<Record<string, unknown>> {
    if (toolName === TOOL_NAMES.refundPayment) {
      return this.executeRefund(args, ctx);
    }
    if (toolName === TOOL_NAMES.issueAccountCredit) {
      return this.executeCredit(args, ctx);
    }
    if (toolName === TOOL_NAMES.createSupportEscalation) {
      return this.executeEscalation(args, ctx);
    }
    throw new BadRequestException({
      code: "UNKNOWN_TOOL",
      message: `No executor for ${toolName}`,
    });
  }

  private async executeRefund(
    args: Record<string, unknown>,
    ctx: { organizationId: string; workspaceId: string; idempotencyKey: string },
  ) {
    const customerId = String(args.customerId);
    const paymentId = String(args.paymentId);
    const amount = Number(args.amount);
    const currency = String(args.currency);
    const reason = String(args.reason);

    const customer = await this.prisma.client.customer.findFirst({
      where: {
        organizationId: ctx.organizationId,
        workspaceId: ctx.workspaceId,
        externalId: customerId,
      },
    });
    if (!customer) {
      throw new NotFoundException({
        code: "CUSTOMER_NOT_FOUND",
        message: `Customer ${customerId} not found`,
      });
    }

    const payment = await this.prisma.client.payment.findFirst({
      where: { customerId: customer.id, externalId: paymentId },
      include: { refunds: true },
    });
    if (!payment) {
      throw new NotFoundException({
        code: "PAYMENT_NOT_FOUND",
        message: `Payment ${paymentId} not found`,
      });
    }
    if (payment.refunds.length > 0) {
      throw new ConflictException({
        code: "DUPLICATE_REFUND",
        message: "A refund already exists for this payment",
      });
    }
    if (Math.abs(payment.amount - amount) > 0.001) {
      throw new BadRequestException({
        code: "AMOUNT_MISMATCH",
        message: `Refund amount ${amount} does not match payment amount ${payment.amount}`,
      });
    }

    const externalId = `REF-${Date.now()}`;
    const refund = await this.prisma.client.refund.create({
      data: {
        customerId: customer.id,
        paymentId: payment.id,
        externalId,
        amount,
        currency,
        status: "SUCCEEDED",
        reason,
        idempotencyKey: ctx.idempotencyKey,
      },
    });

    await this.prisma.client.payment.update({
      where: { id: payment.id },
      data: { status: "REFUNDED" },
    });

    return {
      refundId: refund.externalId,
      paymentId,
      customerId,
      amount,
      currency,
      status: "SUCCEEDED",
    };
  }

  private async executeCredit(
    args: Record<string, unknown>,
    ctx: { organizationId: string; workspaceId: string; idempotencyKey: string },
  ) {
    const customerId = String(args.customerId);
    const customer = await this.prisma.client.customer.findFirst({
      where: {
        organizationId: ctx.organizationId,
        workspaceId: ctx.workspaceId,
        externalId: customerId,
      },
    });
    if (!customer) {
      throw new NotFoundException({
        code: "CUSTOMER_NOT_FOUND",
        message: `Customer ${customerId} not found`,
      });
    }
    const credit = await this.prisma.client.accountCredit.create({
      data: {
        customerId: customer.id,
        externalId: `CR-${Date.now()}`,
        amount: Number(args.amount),
        currency: String(args.currency),
        reason: String(args.reason),
        status: "SUCCEEDED",
        idempotencyKey: ctx.idempotencyKey,
      },
    });
    return {
      creditId: credit.externalId,
      customerId,
      amount: credit.amount,
      currency: credit.currency,
      status: credit.status,
    };
  }

  private async executeEscalation(
    args: Record<string, unknown>,
    ctx: { organizationId: string; workspaceId: string; idempotencyKey: string },
  ) {
    const customerId = String(args.customerId);
    const customer = await this.prisma.client.customer.findFirst({
      where: {
        organizationId: ctx.organizationId,
        workspaceId: ctx.workspaceId,
        externalId: customerId,
      },
    });
    if (!customer) {
      throw new NotFoundException({
        code: "CUSTOMER_NOT_FOUND",
        message: `Customer ${customerId} not found`,
      });
    }
    const escalation = await this.prisma.client.supportEscalation.create({
      data: {
        customerId: customer.id,
        externalId: `ESC-${Date.now()}`,
        priority: String(args.priority),
        summary: String(args.summary),
        status: "OPEN",
        idempotencyKey: ctx.idempotencyKey,
      },
    });
    return {
      escalationId: escalation.externalId,
      customerId,
      priority: escalation.priority,
      status: escalation.status,
    };
  }
}
