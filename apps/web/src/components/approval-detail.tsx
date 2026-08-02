"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import {
  Badge,
  Button,
  Panel,
  Skeleton,
  Textarea,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/utils";

type Approval = {
  id: string;
  status: string;
  toolName: string;
  requiredRole: string;
  riskLevel: string;
  createdAt: string;
  requester: { email: string; name: string };
  arguments?: Record<string, unknown>;
  snapshot?: {
    question: string;
    answer: string;
    decisionSummary: string;
    policyDecision: string;
    citations: Array<{ documentName: string; quote?: string }>;
    matchedRuleName: string;
  };
  executions?: Array<{
    status: string;
    resultJson?: string | null;
    idempotencyKey: string;
  }>;
};

export function ApprovalDetailView() {
  const params = useParams<{
    orgSlug: string;
    workspaceSlug: string;
    approvalId: string;
  }>();
  const { token, user, loading } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const approval = useQuery({
    queryKey: ["approval", params.approvalId, token],
    enabled: !!token,
    queryFn: () =>
      api<Approval>(
        `/approvals/${params.orgSlug}/${params.workspaceSlug}/${params.approvalId}`,
        { token },
      ),
  });

  const mutate = useMutation({
    mutationFn: async (action: "approve" | "reject") => {
      setError(null);
      return api(
        `/approvals/${params.orgSlug}/${params.workspaceSlug}/${params.approvalId}/${action}`,
        {
          method: "POST",
          token,
          body: JSON.stringify({ comment }),
        },
      );
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["approval", params.approvalId] }),
        qc.invalidateQueries({ queryKey: ["approvals"] }),
        qc.invalidateQueries({ queryKey: ["traces"] }),
      ]);
    },
    onError: (err: Error) => setError(err.message),
  });

  const data = approval.data;
  const execution = data?.executions?.[0];

  return (
    <AppShell orgSlug={params.orgSlug} workspaceSlug={params.workspaceSlug}>
      <div className="px-6 py-6">
        {approval.isLoading || !data ? (
          <Skeleton className="h-40" />
        ) : (
          <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
            <div className="grid gap-4">
              <Panel className="p-5">
                <div className="flex items-center gap-2">
                  <h1
                    className="text-3xl"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {data.toolName}
                  </h1>
                  <Badge>{data.status}</Badge>
                </div>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  Rule: {data.snapshot?.matchedRuleName} · Required role:{" "}
                  {data.requiredRole}
                </p>
                <h2 className="mt-5 text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Original question
                </h2>
                <p className="mt-1 text-sm">{data.snapshot?.question}</p>
                <h2 className="mt-5 text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Policy assessment
                </h2>
                <p className="mt-1 text-sm">{data.snapshot?.decisionSummary}</p>
                <p className="mt-2 text-sm leading-relaxed">
                  {data.snapshot?.answer}
                </p>
              </Panel>
              <Panel className="p-5">
                <h2
                  className="text-xl"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Evidence
                </h2>
                <div className="mt-3 grid gap-2">
                  {data.snapshot?.citations?.map((c, idx) => (
                    <div
                      key={`${c.documentName}-${idx}`}
                      className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                    >
                      <div className="font-medium">{c.documentName}</div>
                      {c.quote ? (
                        <p className="mt-1 text-[var(--text-muted)]">
                          “{c.quote}”
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </Panel>
              <Panel className="p-5">
                <h2
                  className="text-xl"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Tool arguments
                </h2>
                <pre
                  className="mt-3 overflow-auto rounded-[8px] bg-[var(--sidebar)] p-3 text-xs text-[var(--sidebar-text)]"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {JSON.stringify(data.arguments, null, 2)}
                </pre>
              </Panel>
            </div>
            <div className="grid gap-4 h-fit">
              <Panel className="p-4">
                <h2 className="font-semibold">Decision</h2>
                <Textarea
                  className="mt-3"
                  label="Comment"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={4}
                  placeholder="Optional rationale"
                />
                {error ? (
                  <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>
                ) : null}
                <div className="mt-3 grid gap-2">
                  <Button
                    disabled={data.status !== "PENDING" || mutate.isPending}
                    onClick={() => mutate.mutate("approve")}
                  >
                    Approve & execute
                  </Button>
                  <Button
                    variant="danger"
                    disabled={data.status !== "PENDING" || mutate.isPending}
                    onClick={() => mutate.mutate("reject")}
                  >
                    Reject
                  </Button>
                </div>
                <p className="mt-3 text-xs text-[var(--text-muted)]">
                  Manager accounts without ADMIN/OWNER privilege will be denied
                  for $750 refunds.
                </p>
              </Panel>
              {execution ? (
                <Panel className="p-4 text-sm">
                  <div className="font-semibold">Execution result</div>
                  <div className="mt-1 text-[var(--text-muted)]">
                    {execution.status}
                  </div>
                  <div className="mt-2 text-xs break-all text-[var(--text-muted)]">
                    {execution.idempotencyKey}
                  </div>
                  <pre
                    className="mt-2 overflow-auto text-xs"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {execution.resultJson}
                  </pre>
                </Panel>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
