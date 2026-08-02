"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  SHOWCASE_REFUND_QUESTION,
  SHOWCASE_RESTRICTED_QUESTION,
} from "@contextgate/shared";
import { AppShell } from "@/components/app-shell";
import { Badge, Button, EmptyState, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { API_URL, api } from "@/lib/utils";

type Conversation = {
  id: string;
  title: string;
  updatedAt: string;
};

type Message = {
  id: string;
  role: string;
  content: string;
  metadataJson: string;
  citations?: Array<{
    documentName: string;
    chunkId: string;
    quote?: string;
    section?: string;
  }>;
  aiRuns?: Array<{
    id: string;
    status: string;
    approvalRequests?: Array<{ id: string; status: string }>;
  }>;
};

function decisionTone(decision?: string) {
  switch (decision) {
    case "ALLOW":
      return "success" as const;
    case "REQUIRES_APPROVAL":
      return "warning" as const;
    case "DENY":
      return "danger" as const;
    case "INSUFFICIENT_EVIDENCE":
      return "info" as const;
    default:
      return "neutral" as const;
  }
}

export default function AssistantPage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const { token, loading: authLoading, user } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState("");
  const [stage, setStage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) router.replace("/login");
  }, [authLoading, user, router]);

  const conversations = useQuery({
    queryKey: ["conversations", params.orgSlug, params.workspaceSlug, token],
    enabled: !!token,
    queryFn: () =>
      api<Conversation[]>(
        `/workspaces/${params.orgSlug}/${params.workspaceSlug}/conversations`,
        { token },
      ),
  });

  useEffect(() => {
    if (!activeId && conversations.data?.[0]) {
      setActiveId(conversations.data[0].id);
    }
  }, [conversations.data, activeId]);

  const conversation = useQuery({
    queryKey: ["conversation", activeId, token],
    enabled: !!token && !!activeId,
    queryFn: () =>
      api<{ messages: Message[] }>(
        `/conversations/${params.orgSlug}/${params.workspaceSlug}/${activeId}`,
        { token },
      ),
  });

  const messages = conversation.data?.messages ?? [];

  async function ensureConversation() {
    if (activeId) return activeId;
    const created = await api<Conversation>(
      `/workspaces/${params.orgSlug}/${params.workspaceSlug}/conversations`,
      {
        method: "POST",
        token,
        body: JSON.stringify({ title: "New conversation" }),
      },
    );
    setActiveId(created.id);
    await qc.invalidateQueries({ queryKey: ["conversations"] });
    return created.id;
  }

  async function send(question: string) {
    if (!question.trim() || !token) return;
    setBusy(true);
    setError(null);
    setStreaming("");
    setStage("Starting…");
    try {
      const conversationId = await ensureConversation();
      const res = await fetch(
        `${API_URL}/api/conversations/${params.orgSlug}/${params.workspaceSlug}/${conversationId}/messages`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ content: question }),
          credentials: "include",
        },
      );
      if (!res.ok || !res.body) {
        throw new Error("Failed to start assistant run");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          const json = line.slice(5).trim();
          if (!json || json === '{"type":"done"}') continue;
          const event = JSON.parse(json) as {
            type: string;
            delta?: string;
            stage?: string;
            summary?: string;
            error?: string;
          };
          if (event.type === "answer.delta" && event.delta) {
            setStreaming((s) => s + event.delta);
          }
          if (event.type === "trace.stage") {
            setStage(event.summary ?? event.stage ?? null);
          }
          if (event.type === "run.failed") {
            setError(event.error ?? "Run failed");
          }
        }
      }
      setDraft("");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["conversation", conversationId] }),
        qc.invalidateQueries({ queryKey: ["conversations"] }),
        qc.invalidateQueries({ queryKey: ["approvals"] }),
        qc.invalidateQueries({ queryKey: ["traces"] }),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
      setStage(null);
      setStreaming("");
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    await send(draft);
  }

  const tip = useMemo(
    () => [
      SHOWCASE_REFUND_QUESTION,
      SHOWCASE_RESTRICTED_QUESTION,
      "What is our refund authority threshold for support agents?",
    ],
    [],
  );

  return (
    <AppShell orgSlug={params.orgSlug} workspaceSlug={params.workspaceSlug}>
      <div className="grid h-[100dvh] lg:grid-cols-[280px_1fr]">
        <aside className="border-r border-[var(--border)] bg-[var(--bg-elevated)] p-4 overflow-auto">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Conversations
            </h1>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                const created = await api<Conversation>(
                  `/workspaces/${params.orgSlug}/${params.workspaceSlug}/conversations`,
                  {
                    method: "POST",
                    token,
                    body: JSON.stringify({ title: "New conversation" }),
                  },
                );
                setActiveId(created.id);
                await qc.invalidateQueries({ queryKey: ["conversations"] });
              }}
            >
              New
            </Button>
          </div>
          <div className="mt-4 grid gap-1">
            {conversations.isLoading ? (
              <>
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </>
            ) : conversations.data?.length ? (
              conversations.data.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={`rounded-[8px] px-3 py-2 text-left text-sm ${
                    activeId === c.id
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "hover:bg-[var(--bg-muted)]"
                  }`}
                >
                  <div className="line-clamp-2 font-medium">{c.title}</div>
                </button>
              ))
            ) : (
              <p className="text-sm text-[var(--text-muted)]">
                No conversations yet.
              </p>
            )}
          </div>
        </aside>

        <section className="flex min-h-0 flex-col">
          <header className="border-b border-[var(--border)] px-6 py-4">
            <h2
              className="text-2xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Assistant
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              Ask against permitted knowledge. Actions require policy checks and
              approvals.
            </p>
          </header>

          <div className="flex-1 overflow-auto px-6 py-5">
            {!messages.length && !streaming ? (
              <EmptyState
                title="Start with the showcase scenario"
                description="Ask the seeded $750 refund question, then inspect the approval and execution trace."
                action={
                  <div className="flex flex-wrap gap-2">
                    {tip.map((q) => (
                      <Button
                        key={q}
                        variant="secondary"
                        size="sm"
                        onClick={() => void send(q)}
                      >
                        {q.slice(0, 48)}…
                      </Button>
                    ))}
                  </div>
                }
              />
            ) : (
              <div className="mx-auto grid max-w-3xl gap-4">
                {messages.map((m) => {
                  const meta = (() => {
                    try {
                      return JSON.parse(m.metadataJson || "{}") as Record<
                        string,
                        unknown
                      >;
                    } catch {
                      return {};
                    }
                  })();
                  const run = m.aiRuns?.[0];
                  const approval = run?.approvalRequests?.[0];
                  return (
                    <Panel key={m.id} className="p-4">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <Badge tone={m.role === "user" ? "accent" : "neutral"}>
                          {m.role === "user" ? "You" : "ContextGate"}
                        </Badge>
                        {typeof meta.policyDecision === "string" ? (
                          <Badge tone={decisionTone(meta.policyDecision)}>
                            {meta.policyDecision}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="whitespace-pre-wrap text-sm leading-relaxed">
                        {m.content}
                      </div>
                      {typeof meta.decisionSummary === "string" ? (
                        <p className="mt-3 text-sm text-[var(--text-muted)]">
                          {meta.decisionSummary}
                        </p>
                      ) : null}
                      {m.citations && m.citations.length > 0 ? (
                        <div className="mt-3 grid gap-2">
                          <div className="text-xs uppercase tracking-wide text-[var(--text-muted)]">
                            Citations
                          </div>
                          {m.citations.map((c) => (
                            <div
                              key={c.chunkId}
                              className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                            >
                              <div className="font-medium">{c.documentName}</div>
                              {c.section ? (
                                <div className="text-xs text-[var(--text-muted)]">
                                  {c.section}
                                </div>
                              ) : null}
                              {c.quote ? (
                                <p className="mt-1 text-[var(--text-muted)]">
                                  “{c.quote}”
                                </p>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      ) : null}
                      {meta.proposedAction &&
                      typeof meta.proposedAction === "object" ? (
                        <div className="mt-3 rounded-[8px] border border-[var(--warning)]/30 bg-[var(--warning-soft)] p-3 text-sm">
                          <div className="font-medium">Proposed action</div>
                          <pre className="mt-2 overflow-auto text-xs" style={{ fontFamily: "var(--font-mono)" }}>
                            {JSON.stringify(meta.proposedAction, null, 2)}
                          </pre>
                        </div>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-2 text-sm">
                        {run ? (
                          <Link
                            className="text-[var(--accent)] underline"
                            href={`/app/${params.orgSlug}/${params.workspaceSlug}/traces/${run.id}`}
                          >
                            Open execution trace
                          </Link>
                        ) : null}
                        {approval ? (
                          <Link
                            className="text-[var(--accent)] underline"
                            href={`/app/${params.orgSlug}/${params.workspaceSlug}/approvals/${approval.id}`}
                          >
                            Approval ({approval.status})
                          </Link>
                        ) : null}
                      </div>
                    </Panel>
                  );
                })}
                {streaming ? (
                  <Panel className="p-4">
                    <Badge tone="neutral">ContextGate</Badge>
                    {stage ? (
                      <p className="mt-2 text-xs text-[var(--text-muted)]">
                        {stage}
                      </p>
                    ) : null}
                    <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                      {streaming}
                    </div>
                  </Panel>
                ) : null}
              </div>
            )}
            {error ? (
              <p className="mx-auto mt-4 max-w-3xl text-sm text-[var(--danger)]">
                {error}
              </p>
            ) : null}
          </div>

          <form
            onSubmit={onSubmit}
            className="border-t border-[var(--border)] bg-[var(--bg-elevated)] px-6 py-4"
          >
            <div className="mx-auto flex max-w-3xl gap-3">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ask a knowledge question or request a governed action…"
                rows={3}
                className="min-h-[84px] flex-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
              <Button type="submit" disabled={busy || !draft.trim()}>
                {busy ? "Running…" : "Send"}
              </Button>
            </div>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
