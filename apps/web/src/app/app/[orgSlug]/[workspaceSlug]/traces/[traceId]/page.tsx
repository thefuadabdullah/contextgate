"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { TraceView } from "@contextgate/shared";
import { AppShell } from "@/components/app-shell";
import { Badge, EmptyState, Panel, Skeleton, StatusDot } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { api, cn } from "@/lib/utils";

const STAGE_ORDER = [
  "REQUEST_RECEIVED",
  "AUTHORIZATION",
  "CLASSIFICATION",
  "RETRIEVAL_STARTED",
  "RETRIEVAL_COMPLETED",
  "RERANKING_COMPLETED",
  "EVIDENCE_SELECTED",
  "MODEL_GENERATION",
  "STRUCTURED_DECISION",
  "TOOL_PROPOSED",
  "APPROVAL_REQUESTED",
  "APPROVAL_DECIDED",
  "TOOL_EXECUTION_STARTED",
  "TOOL_EXECUTION_COMPLETED",
  "FINAL_RESPONSE",
];

function statusTone(status: string) {
  if (["COMPLETED", "EXECUTED", "SUCCEEDED"].includes(status)) return "success" as const;
  if (["WAITING_FOR_APPROVAL", "PENDING", "RUNNING"].includes(status))
    return "warning" as const;
  if (["FAILED", "REJECTED", "EXECUTION_FAILED"].includes(status))
    return "danger" as const;
  return "info" as const;
}

export default function TraceDetailPage() {
  const params = useParams<{
    orgSlug: string;
    workspaceSlug: string;
    traceId: string;
  }>();
  const { token, user, loading } = useAuth();
  const router = useRouter();
  const [openStage, setOpenStage] = useState<string | null>("RETRIEVAL_COMPLETED");

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const trace = useQuery({
    queryKey: ["trace", params.traceId, token],
    enabled: !!token,
    queryFn: () =>
      api<TraceView>(
        `/traces/${params.orgSlug}/${params.workspaceSlug}/${params.traceId}`,
        { token },
      ),
  });

  const data = trace.data;
  const cited = new Set(data?.citations.map((c) => c.chunkId) ?? []);

  return (
    <AppShell orgSlug={params.orgSlug} workspaceSlug={params.workspaceSlug}>
      <div className="px-6 py-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">
              Execution Trace
            </p>
            <h1
              className="text-3xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Lifecycle explorer
            </h1>
          </div>
          <Link
            href={`/app/${params.orgSlug}/${params.workspaceSlug}/traces`}
            className="text-sm text-[var(--accent)] underline"
          >
            All traces
          </Link>
        </div>

        {trace.isLoading ? (
          <div className="grid gap-3">
            <Skeleton className="h-28" />
            <Skeleton className="h-64" />
          </div>
        ) : !data ? (
          <EmptyState
            title="Trace not found"
            description="This run may be outside your permission scope."
          />
        ) : (
          <div className="grid gap-5 xl:grid-cols-[340px_1fr]">
            <Panel className="p-4 h-fit">
              <StatusDot tone={statusTone(data.status)} label={data.status} />
              <p className="mt-3 text-sm leading-relaxed">{data.question}</p>
              <dl className="mt-4 grid gap-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--text-muted)]">User</dt>
                  <dd>{data.userEmail}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--text-muted)]">Model</dt>
                  <dd style={{ fontFamily: "var(--font-mono)" }}>{data.model}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--text-muted)]">Duration</dt>
                  <dd>{data.durationMs != null ? `${data.durationMs} ms` : "—"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--text-muted)]">Tokens</dt>
                  <dd>{data.totalTokens}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--text-muted)]">Est. cost</dt>
                  <dd>${data.estimatedCostUsd.toFixed(5)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--text-muted)]">Query type</dt>
                  <dd>{data.queryType ?? "—"}</dd>
                </div>
              </dl>
              {data.decision ? (
                <div className="mt-4 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">Structured decision</span>
                    <Badge tone={statusTone(data.decision.policyDecision)}>
                      {data.decision.policyDecision}
                    </Badge>
                  </div>
                  <p className="mt-2 text-[var(--text-muted)]">
                    {data.decision.decisionSummary}
                  </p>
                </div>
              ) : null}
              {data.approval ? (
                <div className="mt-3 text-sm">
                  <Link
                    className="text-[var(--accent)] underline"
                    href={`/app/${params.orgSlug}/${params.workspaceSlug}/approvals/${data.approval.id}`}
                  >
                    Approval {data.approval.status}
                  </Link>
                </div>
              ) : null}
              {data.execution ? (
                <div className="mt-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-sm">
                  <div className="font-medium">
                    Execution · {data.execution.toolName}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-1">
                    {data.execution.idempotencyKey}
                  </div>
                  <pre
                    className="mt-2 overflow-auto text-xs"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {JSON.stringify(data.execution.result, null, 2)}
                  </pre>
                </div>
              ) : null}
            </Panel>

            <div className="grid gap-5">
              <Panel className="p-4">
                <h2
                  className="text-xl"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Stage timeline
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Safe operational summaries only — no hidden chain-of-thought.
                </p>
                <ol className="mt-4 grid gap-2">
                  {STAGE_ORDER.map((stage) => {
                    const event = data.events.find((e) => e.stage === stage);
                    if (!event) return null;
                    const open = openStage === stage;
                    return (
                      <li key={stage}>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenStage(open ? null : stage)
                          }
                          className={cn(
                            "w-full rounded-[10px] border px-3 py-3 text-left transition",
                            open
                              ? "border-[var(--accent)] bg-[var(--accent-soft)]/40"
                              : "border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--bg-muted)]",
                          )}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="text-sm font-medium">
                                {stage.replaceAll("_", " ")}
                              </div>
                              <div className="text-sm text-[var(--text-muted)]">
                                {event.summary}
                              </div>
                            </div>
                            <Badge tone="neutral">{event.status}</Badge>
                          </div>
                          {open ? (
                            <pre
                              className="mt-3 overflow-auto rounded-[8px] bg-[var(--sidebar)] p-3 text-xs text-[var(--sidebar-text)]"
                              style={{ fontFamily: "var(--font-mono)" }}
                            >
                              {JSON.stringify(event.metadata, null, 2)}
                            </pre>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </Panel>

              <Panel className="p-4 overflow-auto">
                <h2
                  className="text-xl"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Retrieval candidates
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Vector, keyword, fused, and rerank scores for permitted chunks
                  only.
                </p>
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-[var(--text-muted)]">
                      <tr>
                        <th className="px-2 py-2">Rank</th>
                        <th className="px-2 py-2">Document</th>
                        <th className="px-2 py-2">Excerpt</th>
                        <th className="px-2 py-2">Vector</th>
                        <th className="px-2 py-2">Keyword</th>
                        <th className="px-2 py-2">Fused</th>
                        <th className="px-2 py-2">Rerank</th>
                        <th className="px-2 py-2">Selected</th>
                        <th className="px-2 py-2">Cited</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.retrieval.map((r) => (
                        <tr
                          key={r.chunkId}
                          className="border-t border-[var(--border)] align-top"
                        >
                          <td className="px-2 py-2">{r.rank}</td>
                          <td className="px-2 py-2 font-medium">
                            {r.documentName}
                            {r.section ? (
                              <div className="text-xs text-[var(--text-muted)]">
                                {r.section}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-2 py-2 max-w-[280px] text-[var(--text-muted)]">
                            {r.content.slice(0, 160)}
                            {r.content.length > 160 ? "…" : ""}
                          </td>
                          <td className="px-2 py-2" style={{ fontFamily: "var(--font-mono)" }}>
                            {r.vectorScore.toFixed(3)}
                          </td>
                          <td className="px-2 py-2" style={{ fontFamily: "var(--font-mono)" }}>
                            {r.keywordScore.toFixed(3)}
                          </td>
                          <td className="px-2 py-2" style={{ fontFamily: "var(--font-mono)" }}>
                            {r.fusedScore.toFixed(4)}
                          </td>
                          <td className="px-2 py-2" style={{ fontFamily: "var(--font-mono)" }}>
                            {r.rerankerScore?.toFixed(3) ?? "—"}
                          </td>
                          <td className="px-2 py-2">
                            {r.selected ? (
                              <Badge tone="success">yes</Badge>
                            ) : (
                              <Badge>no</Badge>
                            )}
                          </td>
                          <td className="px-2 py-2">
                            {cited.has(r.chunkId) ? (
                              <Badge tone="accent">cited</Badge>
                            ) : (
                              <Badge>—</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!data.retrieval.length ? (
                    <p className="mt-3 text-sm text-[var(--text-muted)]">
                      No retrieval candidates (empty or fully restricted
                      evidence set).
                    </p>
                  ) : null}
                </div>
              </Panel>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
