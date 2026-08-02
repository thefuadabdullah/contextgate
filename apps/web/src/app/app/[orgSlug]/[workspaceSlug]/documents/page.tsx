"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import {
  Badge,
  Button,
  EmptyState,
  Panel,
  Skeleton,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { API_URL, api } from "@/lib/utils";

type Doc = {
  id: string;
  name: string;
  status: string;
  mimeType: string;
  sizeBytes: number;
  chunkCount: number;
  createdAt: string;
  uploadedBy: { email: string };
  accessRules: Array<{ subjectType: string; role?: string | null }>;
};

export default function DocumentsPage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const { token, user, loading } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const docs = useQuery({
    queryKey: ["documents", params.orgSlug, params.workspaceSlug, token],
    enabled: !!token,
    queryFn: () =>
      api<Doc[]>(
        `/workspaces/${params.orgSlug}/${params.workspaceSlug}/documents`,
        { token },
      ),
  });

  async function onUpload(file: File) {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(
        `${API_URL}/api/workspaces/${params.orgSlug}/${params.workspaceSlug}/documents`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: form,
          credentials: "include",
        },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error?.message ?? "Upload failed");
      }
      await qc.invalidateQueries({ queryKey: ["documents"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <AppShell orgSlug={params.orgSlug} workspaceSlug={params.workspaceSlug}>
      <div className="px-6 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1
              className="text-3xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Documents
            </h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Workspace knowledge with document-level access rules.
            </p>
          </div>
          <div>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              accept=".md,.txt,.markdown,.pdf"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onUpload(file);
              }}
            />
            <Button
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? "Uploading…" : "Upload"}
            </Button>
          </div>
        </div>
        {error ? (
          <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>
        ) : null}
        <Panel className="mt-5 overflow-hidden">
          {docs.isLoading ? (
            <div className="p-4">
              <Skeleton className="h-12" />
            </div>
          ) : !docs.data?.length ? (
            <EmptyState
              title="No documents"
              description="Upload Markdown or TXT policies to power retrieval."
            />
          ) : (
            <table className="min-w-full text-sm">
              <thead className="bg-[var(--bg-muted)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 text-left">Name</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Access</th>
                  <th className="px-4 py-3 text-left">Chunks</th>
                  <th className="px-4 py-3 text-left">Uploader</th>
                </tr>
              </thead>
              <tbody>
                {docs.data.map((d) => (
                  <tr key={d.id} className="border-t border-[var(--border)]">
                    <td className="px-4 py-3">
                      <Link
                        href={`/app/${params.orgSlug}/${params.workspaceSlug}/documents/${d.id}`}
                        className="font-medium text-[var(--accent)] hover:underline"
                      >
                        {d.name}
                      </Link>
                      <div className="text-xs text-[var(--text-muted)]">
                        {(d.sizeBytes / 1024).toFixed(1)} KB · {d.mimeType}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          d.status === "READY"
                            ? "success"
                            : d.status === "FAILED"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {d.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {d.accessRules
                        .map((r) =>
                          r.subjectType === "ROLE"
                            ? `ROLE:${r.role}`
                            : r.subjectType,
                        )
                        .join(", ")}
                    </td>
                    <td className="px-4 py-3">{d.chunkCount}</td>
                    <td className="px-4 py-3">{d.uploadedBy.email}</td>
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
