"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { DEMO_WORKSPACE_SLUG } from "@contextgate/shared";
import { AppShell } from "@/components/app-shell";
import { Badge, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/utils";

type Member = {
  id: string;
  role: string;
  user: { email: string; name: string };
};

export default function MembersPage() {
  const params = useParams<{ orgSlug: string }>();
  const { token, user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const members = useQuery({
    queryKey: ["members", params.orgSlug, token],
    enabled: !!token,
    queryFn: () =>
      api<Member[]>(`/organizations/${params.orgSlug}/members`, { token }),
  });

  return (
    <AppShell orgSlug={params.orgSlug} workspaceSlug={DEMO_WORKSPACE_SLUG}>
      <div className="px-6 py-6">
        <h1 className="text-3xl" style={{ fontFamily: "var(--font-display)" }}>
          Members
        </h1>
        <Panel className="mt-5 overflow-hidden">
          {members.isLoading ? (
            <div className="p-4">
              <Skeleton className="h-10" />
            </div>
          ) : (
            <table className="min-w-full text-sm">
              <thead className="bg-[var(--bg-muted)] text-xs uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 text-left">Name</th>
                  <th className="px-4 py-3 text-left">Email</th>
                  <th className="px-4 py-3 text-left">Role</th>
                </tr>
              </thead>
              <tbody>
                {members.data?.map((m) => (
                  <tr key={m.id} className="border-t border-[var(--border)]">
                    <td className="px-4 py-3">{m.user.name}</td>
                    <td className="px-4 py-3">{m.user.email}</td>
                    <td className="px-4 py-3">
                      <Badge>{m.role}</Badge>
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
