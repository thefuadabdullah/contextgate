"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { DEMO_ORG_SLUG, DEMO_WORKSPACE_SLUG } from "@contextgate/shared";
import { Button, Input, Panel } from "@/components/ui";
import { api } from "@/lib/utils";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ token: string }>("/auth/signup", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      localStorage.setItem("cg_token", result.token);
      router.push(`/app/${DEMO_ORG_SLUG}/${DEMO_WORKSPACE_SLUG}/assistant`);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message}. New signups are not auto-joined to Acme Commerce — use demo accounts for the showcase.`
          : "Signup failed",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12">
      <Panel className="w-full max-w-md p-6">
        <h1 className="text-2xl" style={{ fontFamily: "var(--font-display)" }}>
          Create account
        </h1>
        <form className="mt-6 grid gap-4" onSubmit={onSubmit}>
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            label="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
          <Button type="submit" disabled={busy}>
            {busy ? "Creating…" : "Sign up"}
          </Button>
        </form>
        <p className="mt-4 text-sm text-[var(--text-muted)]">
          Prefer the seeded demo?{" "}
          <Link href="/login" className="text-[var(--accent)] underline">
            Sign in
          </Link>
        </p>
      </Panel>
    </div>
  );
}
