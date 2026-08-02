"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { Badge, Button, EmptyState, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/utils";

type Approval = {
  id: string;
  status: string;
  toolName: string;
  requiredRole: string;
  riskLevel: string;
  requester: { email: string; name: string };
};

export default function ApprovalsPage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const { token, user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const approvals = useQuery({
    queryKey: ["approvals", params.orgSlug, params.workspaceSlug, token],
    enabled: !!token,
    queryFn: () =>
      api<Approval[]>(
        `/workspaces/${params.orgSlug}/${params.workspaceSlug}/approvals`,
        { token },
      ),
  });

  return (
    <AppShell orgSlug={params.orgSlug} workspaceSlug={params.workspaceSlug}>
      <div className="px-6 py-6">
        <h1 className="text-3xl" style={{ fontFamily: "var(--font-display)" }}>
          Approvals
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Human-in-the-loop gate for high-risk tool proposals.
        </p>
        <div className="mt-5 grid gap-3">
          {approvals.isLoading ? (
            <Skeleton className="h-24" />
          ) : !approvals.data?.length ? (
            <Panel>
              <EmptyState
                title="No approval requests"
                description="Action requests that require authorization will appear here."
              />
            </Panel>
          ) : (
            approvals.data.map((a) => (
              <Panel key={a.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-semibold">{a.toolName}</h2>
                      <Badge
                        tone={
                          a.status === "PENDING"
                            ? "warning"
                            : a.status === "EXECUTED"
                              ? "success"
                              : "neutral"
                        }
                      >
                        {a.status}
                      </Badge>
                      <Badge>{a.riskLevel}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-[var(--text-muted)]">
                      Requested by {a.requester.name} · requires {a.requiredRole}
                    </p>
                  </div>
                  <Link
                    href={`/app/${params.orgSlug}/${params.workspaceSlug}/approvals/${a.id}`}
                  >
                    <Button variant="secondary" size="sm">
                      Open
                    </Button>
                  </Link>
                </div>
              </Panel>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
