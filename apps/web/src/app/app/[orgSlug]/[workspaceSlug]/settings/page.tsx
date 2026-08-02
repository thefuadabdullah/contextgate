"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Panel } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

export default function SettingsPage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const { user, loading, memberships } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const org = memberships.find((m) => m.organization.slug === params.orgSlug);

  return (
    <AppShell orgSlug={params.orgSlug} workspaceSlug={params.workspaceSlug}>
      <div className="px-6 py-6">
        <h1 className="text-3xl" style={{ fontFamily: "var(--font-display)" }}>
          Settings
        </h1>
        <Panel className="mt-5 p-5 max-w-2xl">
          <h2 className="font-semibold">Workspace</h2>
          <dl className="mt-3 grid gap-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--text-muted)]">Organization</dt>
              <dd>{org?.organization.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--text-muted)]">Workspace slug</dt>
              <dd style={{ fontFamily: "var(--font-mono)" }}>
                {params.workspaceSlug}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--text-muted)]">Your role</dt>
              <dd>{org?.role}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--text-muted)]">AI provider</dt>
              <dd>mock (local deterministic)</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--text-muted)]">Queue</dt>
              <dd>in-memory (Redis optional)</dd>
            </div>
          </dl>
        </Panel>
      </div>
    </AppShell>
  );
}
