import { Injectable } from "@nestjs/common";
import type { TenantContext, UsageSummary } from "@contextgate/shared";
import { PrismaService } from "../prisma/prisma.module";

@Injectable()
export class UsageService {
  constructor(private readonly prisma: PrismaService) {}

  async summarize(tenant: TenantContext): Promise<UsageSummary> {
    const [runs, usage, approvals, tools] = await Promise.all([
      this.prisma.client.aIRun.findMany({
        where: {
          organizationId: tenant.organizationId,
          workspaceId: tenant.workspaceId,
        },
        select: {
          status: true,
          durationMs: true,
          startedAt: true,
          model: true,
        },
      }),
      this.prisma.client.aIUsageRecord.findMany({
        where: {
          organizationId: tenant.organizationId,
          workspaceId: tenant.workspaceId,
        },
      }),
      this.prisma.client.approvalRequest.count({
        where: {
          organizationId: tenant.organizationId,
          workspaceId: tenant.workspaceId,
        },
      }),
      this.prisma.client.toolExecution.count({
        where: {
          organizationId: tenant.organizationId,
          workspaceId: tenant.workspaceId,
          status: "SUCCEEDED",
        },
      }),
    ]);

    const totalRuns = runs.length;
    const completed = runs.filter((r) =>
      ["COMPLETED", "WAITING_FOR_APPROVAL", "REJECTED"].includes(r.status),
    ).length;
    const failedRuns = runs.filter((r) => r.status === "FAILED").length;
    const successRate = totalRuns === 0 ? 0 : completed / totalRuns;
    const approvalRate = totalRuns === 0 ? 0 : approvals / totalRuns;
    const durations = runs
      .map((r) => r.durationMs)
      .filter((d): d is number => typeof d === "number");
    const averageLatencyMs =
      durations.length === 0
        ? 0
        : Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);

    const totalTokens = usage.reduce((s, u) => s + u.totalTokens, 0);
    const estimatedCostUsd = Number(
      usage.reduce((s, u) => s + u.estimatedCostUsd, 0).toFixed(6),
    );

    const byDayMap = new Map<
      string,
      { date: string; runs: number; tokens: number; costUsd: number }
    >();
    for (const run of runs) {
      const date = run.startedAt.toISOString().slice(0, 10);
      const entry = byDayMap.get(date) ?? {
        date,
        runs: 0,
        tokens: 0,
        costUsd: 0,
      };
      entry.runs += 1;
      byDayMap.set(date, entry);
    }
    for (const u of usage) {
      const date = u.createdAt.toISOString().slice(0, 10);
      const entry = byDayMap.get(date) ?? {
        date,
        runs: 0,
        tokens: 0,
        costUsd: 0,
      };
      entry.tokens += u.totalTokens;
      entry.costUsd += u.estimatedCostUsd;
      byDayMap.set(date, entry);
    }

    const byModelMap = new Map<
      string,
      { model: string; runs: number; tokens: number; costUsd: number }
    >();
    for (const u of usage) {
      const entry = byModelMap.get(u.model) ?? {
        model: u.model,
        runs: 0,
        tokens: 0,
        costUsd: 0,
      };
      entry.runs += 1;
      entry.tokens += u.totalTokens;
      entry.costUsd += u.estimatedCostUsd;
      byModelMap.set(u.model, entry);
    }

    return {
      totalRuns,
      successRate: Number(successRate.toFixed(3)),
      approvalRate: Number(approvalRate.toFixed(3)),
      averageLatencyMs,
      totalTokens,
      estimatedCostUsd,
      toolExecutions: tools,
      failedRuns,
      byDay: [...byDayMap.values()]
        .map((d) => ({ ...d, costUsd: Number(d.costUsd.toFixed(6)) }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      byModel: [...byModelMap.values()]
        .map((d) => ({ ...d, costUsd: Number(d.costUsd.toFixed(6)) }))
        .sort((a, b) => b.tokens - a.tokens),
    };
  }
}
