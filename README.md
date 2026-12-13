# ContextGate

**Production AI Knowledge & Approval Engine**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](#tech-stack)
[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](#tech-stack)
[![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)](#tech-stack)
[![Node](https://img.shields.io/badge/Node-%E2%89%A520-339933?logo=node.js&logoColor=white)](#local-development)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![CI](https://github.com/thefuadabdullah/contextgate/actions/workflows/ci.yml/badge.svg)](https://github.com/thefuadabdullah/contextgate/actions/workflows/ci.yml)

ContextGate is a multi-tenant AI knowledge and action system that combines permission-aware RAG, grounded citations, structured policy evaluation, human approval, safe tool execution, and end-to-end AI execution tracing.

It is **not** a “chat with PDFs” wrapper. The model may recommend actions; the application remains responsible for authorization, approval, execution safety, and auditability.

```text
The model proposes. The application decides.
```

---

## The problem

Organizations want assistants that answer from internal policy and eventually perform operational actions (refunds, credits, escalations). In production that path fails unless engineering owns the control plane around the model:

- tenant isolation and RBAC
- document-level permissions
- retrieval that never leaks unauthorized evidence
- citations that cannot be invented
- structured decisions that can be validated
- human approval for high-risk actions
- idempotent execution
- inspectable traces and audit history

ContextGate demonstrates that controlled path:

```text
Question
  → Authorization
  → Permission-Aware Retrieval
  → Hybrid Search + RRF + Reranking
  → Evidence + Citations
  → Structured Policy Evaluation
  → Proposed Tool Action
  → Human Approval Gate
  → Idempotent Execution
  → Audit + Trace + Usage
```

---

## Key features

### Permission-aware RAG

Document ACLs (organization / workspace / role / user) are resolved **before** chunks become model context. The system does not retrieve everything and ask the model to “ignore” restricted text.

### Hybrid retrieval

Each query runs:

1. deterministic local embeddings (mock provider by default)
2. vector similarity ranking
3. keyword / lexical ranking
4. **Reciprocal Rank Fusion (RRF)**
5. reranking with score persistence for the trace UI

### Grounded citations

The model may only cite chunk IDs that were actually supplied as allowed evidence. Invented citation IDs are dropped server-side.

### Structured AI decisions

Assistant outputs are validated with Zod (`ALLOW` / `DENY` / `REQUIRES_APPROVAL` / `INSUFFICIENT_EVIDENCE` / `NOT_APPLICABLE`, optional typed tool proposal). Invalid structured output cannot drive tool execution.

### Human-in-the-loop execution

Approval rules are evaluated by deterministic application code. Role thresholds (e.g. refunds above $500 require ADMIN+) are enforced independently of model wording.

### Typed tool system

Registered tools (`refundPayment`, `issueAccountCredit`, `createSupportEscalation`) have Zod argument schemas, risk levels, and simulated side effects. Arbitrary code/shell execution is not exposed as a tool.

### Idempotency

Tool executions use stable idempotency keys. The refund table also enforces uniqueness on payment identity so duplicate refunds cannot succeed.

### AI execution trace

Every run records safe operational stages, retrieval candidates/scores, structured decisions, approval state, execution results, latency, and demo usage metrics — **without exposing or persisting hidden model chain-of-thought**.

### RBAC / multi-tenancy

Organizations → workspaces → memberships with capability-based authorization (`assistant.query`, `approval.review`, `trace.read.all`, …).

### Evaluation

A deterministic evaluation suite checks retrieval behavior, citation validity, policy/tool selection, approval expectation, and restricted-document non-leakage — runnable without API keys.

---

## Flagship: AI Execution Trace

The trace explorer is the primary portfolio surface.

```text
User Question
      │
      ▼
Authorization
      │
      ▼
Classification
      │
      ▼
Hybrid Retrieval
      ├── Vector Search
      ├── Keyword Search
      └── RRF
      │
      ▼
Reranking
      │
      ▼
Evidence Selection
      │
      ▼
Structured Policy Decision
      │
      ▼
Tool Proposal
      │
      ▼
Approval Gate
      │
      ▼
Idempotent Execution
      │
      ▼
Audit + Trace
```

The UI surfaces:

| Area | What you see |
| --- | --- |
| Lifecycle | Stage timeline with operational summaries |
| Retrieval | Document, excerpt, vector / keyword / fused / rerank scores, selected vs cited |
| Decision | Validated structured fields (not private reasoning) |
| Action | Proposed tool + sanitized arguments |
| Governance | Approval requirement, approver, execution result, idempotency key |
| Economics | Token-like usage and estimated demo cost |

**ContextGate does not expose or persist hidden model chain-of-thought.**

---

## Architecture

```mermaid
flowchart TB
  Browser[Browser] --> Web[Next.js Web]
  Web -->|JWT / cookies| API[NestJS API]

  subgraph apiLayer [NestJS API]
    Auth[Auth + RBAC + Tenancy]
    Docs[Document Service + ACLs]
    Retr[Retrieval Pipeline]
    AI[AI Decision Layer]
    Appr[Approval Engine]
    Tools[Tool Registry]
    Trace[Trace / Audit / Usage]
  end

  API --> Auth
  API --> Docs
  API --> Retr
  API --> AI
  API --> Appr
  API --> Tools
  API --> Trace

  Retr --> Emb[Embeddings]
  Retr --> Hybrid[Vector + Keyword + RRF]
  Retr --> Rerank[Reranker]
  AI --> Provider[Provider Abstraction]
  Provider --> Mock[Deterministic Mock Provider]
  Tools --> Sim[Simulated Business Effects]

  Docs --> Store[(Local file storage)]
  Auth --> DB[(SQLite default)]
  Retr --> DB
  Appr --> DB
  Tools --> DB
  Trace --> DB

  subgraph optional [Optional production path]
    PG[(PostgreSQL + pgvector)]
    Redis[(Redis / BullMQ)]
  end
```

| Mode | What runs today |
| --- | --- |
| **Default local demo** | SQLite, in-memory queue, mock AI/embeddings/reranker — clone and run without Docker or API keys |
| **Extension points** | Docker Compose for Postgres+pgvector and Redis; AI factory ready for real providers; object-storage abstraction for files |

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 15 (App Router), React, TypeScript, Tailwind, TanStack Query |
| API | NestJS 11, TypeScript, Zod, Jose (JWT) |
| Shared contracts | `@contextgate/shared` — roles, capabilities, schemas |
| AI package | `@contextgate/ai` — provider interfaces, mock models, chunking, RRF, rerank, citations |
| Persistence | Prisma + **SQLite** (default local) |
| Production DB path | Docker Compose for **PostgreSQL + pgvector** + Redis (optional) |
| Retrieval | Hybrid vector + keyword + Reciprocal Rank Fusion + reranking |
| Testing | Vitest unit/behavior tests, Playwright login smoke, `pnpm eval`, API showcase smoke |
| Monorepo | pnpm workspaces + Turborepo |

---

## Security model

- **Tenant boundaries** — org/workspace membership derived from the authenticated user, not trusted client-supplied IDs alone
- **Capabilities** — centralized RBAC checks rather than scattered role comparisons
- **Document ACLs** — role-gated documents (e.g. executive compensation) never enter unauthorized retrieval sets
- **Permission-aware retrieval** — filter first, then embed/search/rerank
- **Structured validation** — Zod for assistant decisions and tool arguments
- **Citation validation** — only allowed evidence chunk IDs survive
- **Deterministic approval** — application rules override model “policy opinions”
- **Idempotency + uniqueness** — duplicate refunds blocked at execution and data layers
- **Prompt-injection boundary** — retrieved document text is treated as untrusted data, not system instructions

```text
The model proposes. The application decides.
```

---

## Demo scenario

Seeded organization **Acme Commerce** / workspace **Customer Operations**.

| Entity | Value |
| --- | --- |
| Customer | `CUS-1042` |
| Payment | `PAY-9007` |
| Amount | `$750` |

**Showcase question**

```text
Can we refund customer CUS-1042's $750 payment PAY-9007?
The customer says the service was never delivered.
```

**Expected path**

```text
Relevant policies retrieved
        ↓
Evidence reranked + cited
        ↓
Policy decision: REQUIRES_APPROVAL
        ↓
refundPayment proposed
        ↓
manager@acme.demo approval → 403 (insufficient role)
        ↓
owner@acme.demo approval → accepted
        ↓
Refund EXECUTED once
        ↓
Duplicate execution prevented
        ↓
Full execution trace recorded
```

**Restricted-document check**

Agent asks: `What is the CEO's compensation?`

Expected: `INSUFFICIENT_EVIDENCE` — restricted chunks never enter retrieval context for MEMBER. OWNER (ADMIN+) may retrieve the role-gated document when permitted.

---

## Screenshots

Capture clean UI shots into `docs/images/` after a local run:

| Suggested file | Subject |
| --- | --- |
| `docs/images/assistant.png` | Assistant with citations + proposed action |
| `docs/images/trace.png` | Execution Trace explorer |
| `docs/images/approval.png` | Approval detail |
| `docs/images/documents.png` | Documents / ACL view |

The Execution Trace view is the intended flagship screenshot.

---

## Local development

```bash
pnpm install
cp .env.example .env
pnpm db:setup          # Prisma schema push + Acme Commerce seed
pnpm predev            # build shared packages + Nest API
pnpm dev               # API :4000 + Web :3000
```

| Surface | URL |
| --- | --- |
| Web | http://localhost:3000 |
| API Swagger | http://localhost:4000/api/docs |

Optional Docker dependencies (Postgres + Redis):

```bash
docker compose up -d
```

Then point `DATABASE_URL` / `QUEUE_MODE` at those services as documented in `.env.example`.

### Demo accounts

Local seeded credentials only — **not** production secrets.

| Email | Role |
| --- | --- |
| `agent@acme.demo` | MEMBER |
| `manager@acme.demo` | APPROVER |
| `owner@acme.demo` | OWNER |
| `auditor@acme.demo` | VIEWER |

Password for all: `demo1234!`

### Showcase smoke (API running)

```bash
pnpm smoke
```

Asserts refund approval gating, owner execution, and restricted-document behavior.

---

## Testing

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm eval
pnpm build
```

```bash
pnpm test:e2e
```

- Default Playwright coverage includes the **login page smoke**.
- Set `E2E_FULL=1` and run with **both** web and API available for the extended assistant journey test.

CI (GitHub Actions) runs install → db setup → `predev` → lint → typecheck → test → eval → build using the mock AI path (no provider keys).

---

## Verified status

Current local validation for this repository:

```text
✓ Lint
✓ TypeScript
✓ 17 unit/integration tests
✓ 5/5 evaluation cases
✓ Production build
✓ Login E2E smoke
✓ Refund/approval API showcase smoke
```

Showcase behavior verified:

```text
REQUIRES_APPROVAL → manager 403 → owner EXECUTED
→ duplicate execution prevented
→ restricted query → INSUFFICIENT_EVIDENCE
```

---

## Project structure

```text
contextgate/
├── apps/
│   ├── web/                 # Next.js UI (assistant, traces, approvals, docs, usage)
│   └── api/                 # NestJS control plane (auth, RAG, tools, approvals)
├── packages/
│   ├── shared/              # Roles, capabilities, Zod contracts
│   ├── ai/                  # Providers, retrieval, RRF, rerank, citations
│   ├── db/                  # Prisma schema, seed, path helpers
│   └── config/              # Env validation
├── evals/                   # Deterministic evaluation datasets + runner
├── docs/images/             # Screenshot placeholders
├── docker/                  # Postgres init (pgvector)
├── docker-compose.yml
├── .github/workflows/ci.yml
├── PRD.md
└── README.md
```

---

## Design decisions

### Permission filtering before model context

Authorization bugs compound when unauthorized text reaches the model. Filtering at retrieval time is cheaper and safer than prompt-level “please ignore.”

### Deterministic approval enforcement

LLMs are probabilistic. Refund thresholds and approver roles are not. Application code evaluates rules after any model proposal.

### Typed, validated tools

Tool names and schemas are server-owned. The model cannot invent executable tools or bypass argument validation.

### Idempotent execution

Approvals and retries must not create duplicate financial side effects. Idempotency keys plus unique payment refund constraints close that gap.

### Traces without chain-of-thought

Operators need stages, scores, decisions, and outcomes. They do not need private model reasoning, and storing it creates unnecessary risk.

### Deterministic mock AI by default

Reproducible demos, CI, and evaluations without API keys. The same interfaces support swapping in OpenAI/Anthropic (or others) later.

---

## Current limitations

Explicit local-demo tradeoffs:

| Area | Current default | Production extension |
| --- | --- | --- |
| Database | SQLite + in-process vectors | PostgreSQL + pgvector ANN |
| Queue | In-memory job handoff | Redis + BullMQ workers |
| AI | Deterministic mock provider | Real chat/embed/rerank providers |
| PDF | Limited text extraction | Stronger ingestion / OCR if required |
| E2E | Login smoke by default | `E2E_FULL=1` with both apps running |

Honesty here is intentional: the architecture shows where real infrastructure plugs in without pretending the portfolio default is a multi-region deployment.

---

## Future production path

- PostgreSQL + pgvector indexes for scale
- Redis/BullMQ for durable ingestion workers
- Real model providers via the existing AI factory
- S3/R2-compatible object storage
- SSO / OIDC
- OpenTelemetry export
- Sandboxed real payment/provider integrations
- Stronger multi-step approval graphs if product complexity demands them

---

## License

MIT © Fuad Abdullah — see [LICENSE](./LICENSE).
