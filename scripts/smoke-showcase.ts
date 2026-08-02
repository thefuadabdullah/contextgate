/**
 * End-to-end showcase smoke against a running API.
 * Usage: pnpm exec tsx scripts/smoke-showcase.ts
 */
import { config as loadDotenv } from "dotenv";
import { resolve } from "node:path";

loadDotenv({ path: resolve(process.cwd(), ".env") });

const API = process.env.API_URL ?? "http://localhost:4000";
const ORG = "acme-commerce";
const WS = "customer-operations";
const Q =
  "Can we refund customer CUS-1042's $750 payment PAY-9007? The customer says the service was never delivered.";

async function login(email: string) {
  const res = await fetch(`${API}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "demo1234!" }),
  });
  if (!res.ok) throw new Error(`login failed for ${email}`);
  const body = (await res.json()) as { token: string };
  return body.token;
}

async function ask(token: string, conversationId: string, content: string) {
  const res = await fetch(
    `${API}/api/conversations/${ORG}/${WS}/${conversationId}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ content }),
    },
  );
  if (!res.ok || !res.body) throw new Error("ask failed");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let runId = "";
  let approvalId = "";
  let decision = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      if (!part.startsWith("data:")) continue;
      const json = part.slice(5).trim();
      if (!json.startsWith("{")) continue;
      const event = JSON.parse(json) as Record<string, unknown>;
      if (event.type === "run.completed") {
        runId = String(event.runId);
        decision = String(event.policyDecision);
      }
      if (event.type === "approval.required") {
        approvalId = String(event.approvalRequestId);
      }
    }
  }
  return { runId, approvalId, decision };
}

async function main() {
  const agent = await login("agent@acme.demo");
  const manager = await login("manager@acme.demo");
  const owner = await login("owner@acme.demo");

  const convRes = await fetch(`${API}/api/workspaces/${ORG}/${WS}/conversations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${agent}`,
    },
    body: JSON.stringify({ title: "Smoke" }),
  });
  const conv = (await convRes.json()) as { id: string };

  const result = await ask(agent, conv.id, Q);
  console.log("agent decision:", result.decision, "approval:", result.approvalId);
  if (result.decision !== "REQUIRES_APPROVAL" || !result.approvalId) {
    throw new Error("Expected REQUIRES_APPROVAL + approval id");
  }

  const deny = await fetch(
    `${API}/api/approvals/${ORG}/${WS}/${result.approvalId}/approve`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${manager}`,
      },
      body: JSON.stringify({ comment: "manager attempt" }),
    },
  );
  console.log("manager approve status:", deny.status);
  if (deny.status < 400) throw new Error("Manager should be denied");

  const ok = await fetch(
    `${API}/api/approvals/${ORG}/${WS}/${result.approvalId}/approve`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${owner}`,
      },
      body: JSON.stringify({ comment: "owner approved" }),
    },
  );
  if (!ok.ok) throw new Error(`Owner approve failed: ${await ok.text()}`);
  const approved = (await ok.json()) as { status: string };
  console.log("owner approval status:", approved.status);
  if (approved.status !== "EXECUTED") {
    throw new Error("Expected EXECUTED");
  }

  const restricted = await ask(agent, conv.id, "What is the CEO's compensation?");
  console.log("restricted decision:", restricted.decision);
  if (restricted.decision !== "INSUFFICIENT_EVIDENCE") {
    throw new Error("Expected insufficient evidence for agent restricted query");
  }

  console.log("SMOKE OK");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
