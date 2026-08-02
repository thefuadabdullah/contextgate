import Link from "next/link";
import { Button } from "@/components/ui";

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div
          className="text-xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          ContextGate
        </div>
        <div className="flex gap-2">
          <Link href="/login">
            <Button variant="secondary">Sign in</Button>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-20 pt-10">
        <p className="text-sm uppercase tracking-[0.18em] text-[var(--text-muted)]">
          Production AI control plane
        </p>
        <h1
          className="mt-4 max-w-3xl text-5xl leading-[1.05]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          ContextGate
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-[var(--text-muted)] leading-relaxed">
          An enterprise knowledge and approval engine that retrieves only
          permitted evidence, proposes typed actions, requires human
          authorization when policy demands it, and records every stage in an
          inspectable execution trace.
        </p>
        <div className="mt-8 flex gap-3">
          <Link href="/login">
            <Button>Open demo</Button>
          </Link>
          <a href="https://github.com" target="_blank" rel="noreferrer">
            <Button variant="secondary">Architecture notes</Button>
          </a>
        </div>
        <div className="mt-16 grid gap-6 md:grid-cols-3">
          {[
            {
              title: "Permission-aware RAG",
              body: "Authorization filters run before chunks become model context. Restricted documents never leak into citations.",
            },
            {
              title: "Governed tools",
              body: "The model proposes. Deterministic approval rules and Zod validation decide. Idempotent execution prevents duplicate refunds.",
            },
            {
              title: "Execution trace",
              body: "A recruiter-ready observability surface for retrieval scores, policy decisions, approvals, and tool results — without chain-of-thought.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)] p-5"
            >
              <h2
                className="text-xl"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {item.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
