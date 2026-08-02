"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { DEMO_ORG_SLUG, DEMO_WORKSPACE_SLUG } from "@contextgate/shared";
import { useAuth } from "@/lib/auth-context";
import { Button, Input, Panel } from "@/components/ui";

const DEMOS = [
  { email: "agent@acme.demo", label: "Support agent (MEMBER)" },
  { email: "manager@acme.demo", label: "Manager (APPROVER)" },
  { email: "owner@acme.demo", label: "Owner (ADMIN+)" },
  { email: "auditor@acme.demo", label: "Auditor (VIEWER)" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("agent@acme.demo");
  const [password, setPassword] = useState("demo1234!");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      router.push(`/app/${DEMO_ORG_SLUG}/${DEMO_WORKSPACE_SLUG}/assistant`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <section className="relative overflow-hidden px-8 py-12 lg:px-14 lg:py-16 text-[var(--sidebar-text)] bg-[var(--sidebar)]">
        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />
        <div className="relative max-w-lg">
          <p className="text-sm uppercase tracking-[0.18em] text-[var(--sidebar-muted)]">
            ContextGate
          </p>
          <h1
            className="mt-4 text-4xl leading-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            From knowledge retrieval to governed action.
          </h1>
          <p className="mt-4 text-[var(--sidebar-muted)] leading-relaxed">
            Permission-aware RAG, structured policy decisions, human approval,
            idempotent tool execution, and a full AI execution trace — without
            exposing private model reasoning.
          </p>
          <ul className="mt-8 grid gap-3 text-sm text-[var(--sidebar-muted)]">
            <li>Tenant-isolated, capability-based authorization</li>
            <li>Hybrid retrieval with permission filtering before context</li>
            <li>Approval state machine with duplicate-refund protection</li>
          </ul>
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <Panel className="w-full max-w-md p-6">
          <h2
            className="text-2xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Sign in
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Use seeded Acme Commerce demo accounts.
          </p>
          <form className="mt-6 grid gap-4" onSubmit={onSubmit}>
            <Input
              label="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
            />
            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
            {error ? (
              <p className="text-sm text-[var(--danger)]">{error}</p>
            ) : null}
            <Button type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>
          <div className="mt-6 grid gap-2">
            <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">
              Demo accounts
            </p>
            {DEMOS.map((d) => (
              <button
                key={d.email}
                type="button"
                className="text-left text-sm rounded-[8px] border border-[var(--border)] px-3 py-2 hover:bg-[var(--bg-muted)]"
                onClick={() => {
                  setEmail(d.email);
                  setPassword("demo1234!");
                }}
              >
                <div className="font-medium">{d.email}</div>
                <div className="text-xs text-[var(--text-muted)]">{d.label}</div>
              </button>
            ))}
          </div>
          <p className="mt-6 text-sm text-[var(--text-muted)]">
            No account?{" "}
            <Link href="/signup" className="text-[var(--accent)] underline">
              Create one
            </Link>
          </p>
        </Panel>
      </section>
    </div>
  );
}
