"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { Badge, EmptyState, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/utils";

type TraceRow = {
  id: string;
  question: string;
  status: string;
  startedAt: string;
  durationMs: number | null;
  user: { email: string };
  approvalRequests: Array<{ id: string; status: string; toolName: string }>;
};

export default function TracesPage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const { token, user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const traces = useQuery({
    queryKey: ["traces", params.orgSlug, params.workspaceSlug, token],
    enabled: !!token,
    queryFn: () =>
      api<TraceRow[]>(
        `/workspaces/${params.orgSlug}/${params.workspaceSlug}/traces`,
        { token },
      ),
  });

  return (
    <AppShell orgSlug={params.orgSlug} workspaceSlug={params.workspaceSlug}>
      <div className="px-6 py-6">
        <h1 className="text-3xl" style={{ fontFamily: "var(--font-display)" }}>
          Execution traces
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Inspect authorization, retrieval, decisions, approvals, and tool
          execution for every AI run.
        </p>
        <Panel className="mt-5 overflow-hidden">
          {traces.isLoading ? (
            <div className="p-4 grid gap-2">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : !traces.data?.length ? (
            <EmptyState
              title="No traces yet"
              description="Ask a question in the assistant to generate an execution trace."
            />
          ) : (
            <table className="min-w-full text-sm">
              <thead className="bg-[var(--bg-muted)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 text-left">Question</th>
                  <th className="px-4 py-3 text-left">User</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Duration</th>
                  <th className="px-4 py-3 text-left">Started</th>
                </tr>
              </thead>
              <tbody>
                {traces.data.map((t) => (
                  <tr key={t.id} className="border-t border-[var(--border)]">
                    <td className="px-4 py-3">
                      <Link
                        href={`/app/${params.orgSlug}/${params.workspaceSlug}/traces/${t.id}`}
                        className="font-medium text-[var(--accent)] hover:underline"
                      >
                        {t.question.slice(0, 90)}
                        {t.question.length > 90 ? "…" : ""}
                      </Link>
                      {t.approvalRequests[0] ? (
                        <div className="mt-1 text-xs text-[var(--text-muted)]">
                          Approval: {t.approvalRequests[0].toolName} (
                          {t.approvalRequests[0].status})
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">{t.user.email}</td>
                    <td className="px-4 py-3">
                      <Badge>{t.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {t.durationMs != null ? `${t.durationMs} ms` : "—"}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">
                      {new Date(t.startedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </AppShell>
  );
}
