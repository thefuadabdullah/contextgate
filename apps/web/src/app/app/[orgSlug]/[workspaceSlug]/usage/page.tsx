"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { UsageSummary } from "@contextgate/shared";
import { AppShell } from "@/components/app-shell";
import { EmptyState, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/utils";

export default function UsagePage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const { token, user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const usage = useQuery({
    queryKey: ["usage", params.orgSlug, params.workspaceSlug, token],
    enabled: !!token,
    queryFn: () =>
      api<UsageSummary>(
        `/workspaces/${params.orgSlug}/${params.workspaceSlug}/usage`,
        { token },
      ),
    retry: false,
  });

  return (
    <AppShell orgSlug={params.orgSlug} workspaceSlug={params.workspaceSlug}>
      <div className="px-6 py-6">
        <h1 className="text-3xl" style={{ fontFamily: "var(--font-display)" }}>
          Usage
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Operational AI metrics for this workspace.
        </p>
        {usage.isError ? (
          <Panel className="mt-5">
            <EmptyState
              title="Usage unavailable"
              description={
                usage.error instanceof Error
                  ? usage.error.message
                  : "You may not have usage.read permission."
              }
            />
          </Panel>
        ) : usage.isLoading || !usage.data ? (
          <div className="mt-5 grid gap-3 md:grid-cols-4">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : (
          <>
            <div className="mt-5 grid gap-3 md:grid-cols-4">
              {[
                ["AI runs", usage.data.totalRuns],
                ["Success rate", `${Math.round(usage.data.successRate * 100)}%`],
                ["Avg latency", `${usage.data.averageLatencyMs} ms`],
                ["Est. cost", `$${usage.data.estimatedCostUsd.toFixed(4)}`],
                ["Tokens", usage.data.totalTokens],
                ["Tool executions", usage.data.toolExecutions],
                ["Failed runs", usage.data.failedRuns],
                [
                  "Approval rate",
                  `${Math.round(usage.data.approvalRate * 100)}%`,
                ],
              ].map(([label, value]) => (
                <Panel key={String(label)} className="p-4">
                  <div className="text-xs uppercase tracking-wide text-[var(--text-muted)]">
                    {label}
                  </div>
                  <div
                    className="mt-2 text-2xl"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {value}
                  </div>
                </Panel>
              ))}
            </div>
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <Panel className="p-4">
                <h2 className="font-semibold">By day</h2>
                <table className="mt-3 w-full text-sm">
                  <thead className="text-xs uppercase text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 text-left">Date</th>
                      <th className="py-2 text-left">Runs</th>
                      <th className="py-2 text-left">Tokens</th>
                      <th className="py-2 text-left">Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.data.byDay.map((d) => (
                      <tr key={d.date} className="border-t border-[var(--border)]">
                        <td className="py-2">{d.date}</td>
                        <td className="py-2">{d.runs}</td>
                        <td className="py-2">{d.tokens}</td>
                        <td className="py-2">${d.costUsd.toFixed(4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
              <Panel className="p-4">
                <h2 className="font-semibold">By model</h2>
                <table className="mt-3 w-full text-sm">
                  <thead className="text-xs uppercase text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 text-left">Model</th>
                      <th className="py-2 text-left">Ops</th>
                      <th className="py-2 text-left">Tokens</th>
                      <th className="py-2 text-left">Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.data.byModel.map((d) => (
                      <tr
                        key={d.model}
                        className="border-t border-[var(--border)]"
                      >
                        <td className="py-2">{d.model}</td>
                        <td className="py-2">{d.runs}</td>
                        <td className="py-2">{d.tokens}</td>
                        <td className="py-2">${d.costUsd.toFixed(4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
