"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { Badge, Button, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/utils";

type DocDetail = {
  id: string;
  name: string;
  status: string;
  errorMessage?: string | null;
  chunkCount: number;
  accessRules: Array<{
    id: string;
    subjectType: string;
    role?: string | null;
  }>;
  chunks: Array<{
    id: string;
    chunkIndex: number;
    content: string;
    section?: string | null;
    tokenCount: number;
  }>;
};

export default function DocumentDetailPage() {
  const params = useParams<{
    orgSlug: string;
    workspaceSlug: string;
    documentId: string;
  }>();
  const { token, user, loading } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [role, setRole] = useState("ADMIN");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const doc = useQuery({
    queryKey: ["document", params.documentId, token],
    enabled: !!token,
    queryFn: () =>
      api<DocDetail>(
        `/documents/${params.orgSlug}/${params.workspaceSlug}/${params.documentId}`,
        { token },
      ),
  });

  async function saveAccess(subjectType: string, accessRole?: string) {
    setMessage(null);
    await api(
      `/documents/${params.orgSlug}/${params.workspaceSlug}/${params.documentId}/access`,
      {
        method: "PUT",
        token,
        body: JSON.stringify({
          rules: [
            {
              subjectType,
              role: accessRole,
            },
          ],
        }),
      },
    );
    setMessage("Access rules updated");
    await qc.invalidateQueries({ queryKey: ["document", params.documentId] });
  }

  return (
    <AppShell orgSlug={params.orgSlug} workspaceSlug={params.workspaceSlug}>
      <div className="px-6 py-6">
        {doc.isLoading || !doc.data ? (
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
                    {doc.data.name}
                  </h1>
                  <Badge>{doc.data.status}</Badge>
                </div>
                {doc.data.errorMessage ? (
                  <p className="mt-2 text-sm text-[var(--danger)]">
                    {doc.data.errorMessage}
                  </p>
                ) : null}
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  {doc.data.chunkCount} chunks indexed
                </p>
              </Panel>
              <Panel className="p-5">
                <h2
                  className="text-xl"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Chunks
                </h2>
                <div className="mt-3 grid gap-3">
                  {doc.data.chunks.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-[8px] border border-[var(--border)] bg-[var(--bg)] p-3 text-sm"
                    >
                      <div className="text-xs text-[var(--text-muted)]">
                        #{c.chunkIndex}
                        {c.section ? ` · ${c.section}` : ""} · {c.tokenCount}{" "}
                        tokens
                      </div>
                      <p className="mt-2 whitespace-pre-wrap leading-relaxed">
                        {c.content}
                      </p>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
            <Panel className="p-4 h-fit">
              <h2 className="font-semibold">Access rules</h2>
              <ul className="mt-3 grid gap-2 text-sm">
                {doc.data.accessRules.map((r) => (
                  <li
                    key={r.id}
                    className="rounded-[8px] border border-[var(--border)] px-3 py-2"
                  >
                    {r.subjectType}
                    {r.role ? ` · ${r.role}+` : ""}
                  </li>
                ))}
              </ul>
              <div className="mt-4 grid gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void saveAccess("WORKSPACE")}
                >
                  Workspace-wide
                </Button>
                <div className="flex gap-2">
                  <select
                    className="flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-2 text-sm"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    {["OWNER", "ADMIN", "APPROVER", "MEMBER", "VIEWER"].map(
                      (r) => (
                        <option key={r} value={r}>
                          {r}+
                        </option>
                      ),
                    )}
                  </select>
                  <Button
                    size="sm"
                    onClick={() => void saveAccess("ROLE", role)}
                  >
                    Set role gate
                  </Button>
                </div>
                {message ? (
                  <p className="text-sm text-[var(--success)]">{message}</p>
                ) : null}
              </div>
            </Panel>
          </div>
        )}
      </div>
    </AppShell>
  );
}
