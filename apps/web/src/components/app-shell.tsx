"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  GitBranch,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui";

const NAV = [
  { href: "assistant", label: "Assistant", icon: MessageSquare },
  { href: "documents", label: "Documents", icon: FileText },
  { href: "approvals", label: "Approvals", icon: ShieldCheck },
  { href: "traces", label: "Traces", icon: GitBranch },
  { href: "usage", label: "Usage", icon: LayoutDashboard },
  { href: "settings", label: "Settings", icon: Settings },
];

export function AppShell({
  orgSlug,
  workspaceSlug,
  children,
}: {
  orgSlug: string;
  workspaceSlug: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, memberships, logout } = useAuth();
  const org = memberships.find((m) => m.organization.slug === orgSlug);
  const workspace = org?.organization.workspaces.find(
    (w) => w.slug === workspaceSlug,
  );

  return (
    <div className="min-h-screen grid lg:grid-cols-[240px_1fr]">
      <aside className="bg-[var(--sidebar)] text-[var(--sidebar-text)] px-4 py-5 flex flex-col gap-6">
        <div>
          <div
            className="text-xl tracking-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            ContextGate
          </div>
          <p className="mt-1 text-xs text-[var(--sidebar-muted)]">
            Knowledge → Governed Action
          </p>
        </div>

        <div className="rounded-[10px] bg-white/5 p-3 text-sm">
          <div className="text-[var(--sidebar-muted)] text-xs uppercase tracking-wide">
            Organization
          </div>
          <div className="mt-1 font-medium">
            {org?.organization.name ?? orgSlug}
          </div>
          <div className="mt-2 text-[var(--sidebar-muted)] text-xs uppercase tracking-wide">
            Workspace
          </div>
          <div className="mt-1">{workspace?.name ?? workspaceSlug}</div>
          {org ? (
            <div className="mt-2 text-xs text-[var(--sidebar-muted)]">
              Role: {org.role}
            </div>
          ) : null}
        </div>

        <nav className="grid gap-1">
          {NAV.map((item) => {
            const href = `/app/${orgSlug}/${workspaceSlug}/${item.href}`;
            const active = pathname?.startsWith(href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={href}
                className={cn(
                  "flex items-center gap-2 rounded-[8px] px-3 py-2 text-sm transition",
                  active
                    ? "bg-white/12 text-white"
                    : "text-[var(--sidebar-muted)] hover:bg-white/6 hover:text-white",
                )}
              >
                <Icon size={16} />
                {item.label}
              </Link>
            );
          })}
          <Link
            href={`/app/${orgSlug}/members`}
            className={cn(
              "flex items-center gap-2 rounded-[8px] px-3 py-2 text-sm transition",
              pathname?.includes("/members")
                ? "bg-white/12 text-white"
                : "text-[var(--sidebar-muted)] hover:bg-white/6 hover:text-white",
            )}
          >
            <Users size={16} />
            Members
          </Link>
        </nav>

        <div className="mt-auto grid gap-2">
          <div className="text-sm text-[var(--sidebar-muted)]">
            {user?.name}
            <div className="text-xs">{user?.email}</div>
          </div>
          <Button
            variant="secondary"
            className="!bg-white/8 !text-white !border-white/10"
            onClick={async () => {
              await logout();
              router.push("/login");
            }}
          >
            <LogOut size={14} />
            Sign out
          </Button>
        </div>
      </aside>
      <main className="min-w-0">{children}</main>
    </div>
  );
}
