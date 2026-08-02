import type { OrganizationRole } from "./roles";
import type { Capability } from "./capabilities";
import type {
  AIRunStatus,
  ApprovalStatus,
  Citation,
  PolicyDecision,
  QueryType,
  RiskLevel,
} from "./schemas";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
};

export type TenantContext = {
  user: AuthUser;
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  workspaceId: string;
  workspaceSlug: string;
  workspaceName: string;
  role: OrganizationRole;
  capabilities: readonly Capability[];
};

export type RetrievalCandidate = {
  chunkId: string;
  documentId: string;
  documentName: string;
  content: string;
  section?: string;
  page?: number;
  vectorScore: number;
  keywordScore: number;
  fusedScore: number;
  rerankerScore?: number;
  rank: number;
  selected: boolean;
};

export type StreamEvent =
  | { type: "trace.stage"; stage: string; summary: string; status: string }
  | { type: "retrieval.completed"; candidateCount: number }
  | { type: "answer.delta"; delta: string }
  | { type: "citation.available"; citations: Citation[] }
  | {
      type: "action.proposed";
      toolName: string;
      arguments: Record<string, unknown>;
      reason: string;
    }
  | {
      type: "approval.required";
      approvalRequestId: string;
      requiredRole: string;
    }
  | {
      type: "run.completed";
      runId: string;
      status: AIRunStatus;
      policyDecision: PolicyDecision;
      messageId: string;
    }
  | { type: "run.failed"; runId: string; error: string };

export type ApprovalSnapshot = {
  question: string;
  answer: string;
  policyDecision: PolicyDecision;
  decisionSummary: string;
  citations: Citation[];
  toolName: string;
  arguments: Record<string, unknown>;
  riskLevel: RiskLevel;
  requiredRole: OrganizationRole;
  matchedRuleName: string;
};

export type ToolExecutionResult = {
  success: boolean;
  result: Record<string, unknown>;
  error?: string;
};

export type UsageSummary = {
  totalRuns: number;
  successRate: number;
  approvalRate: number;
  averageLatencyMs: number;
  totalTokens: number;
  estimatedCostUsd: number;
  toolExecutions: number;
  failedRuns: number;
  byDay: Array<{ date: string; runs: number; tokens: number; costUsd: number }>;
  byModel: Array<{ model: string; runs: number; tokens: number; costUsd: number }>;
};

export type TraceView = {
  id: string;
  status: AIRunStatus;
  queryType: QueryType | null;
  question: string;
  userEmail: string;
  model: string;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  totalTokens: number;
  estimatedCostUsd: number;
  events: Array<{
    id: string;
    sequence: number;
    stage: string;
    status: string;
    summary: string;
    metadata: Record<string, unknown>;
    startedAt: string;
    completedAt: string | null;
    durationMs: number | null;
  }>;
  retrieval: RetrievalCandidate[];
  decision: {
    answer: string;
    confidence: string;
    evidenceSufficient: boolean;
    policyDecision: PolicyDecision;
    decisionSummary: string;
    proposedAction: {
      toolName: string;
      arguments: Record<string, unknown>;
      reason: string;
    } | null;
  } | null;
  citations: Citation[];
  approval: {
    id: string;
    status: ApprovalStatus;
    requiredRole: string;
    decidedByEmail?: string;
    comment?: string;
    decidedAt?: string;
  } | null;
  execution: {
    toolName: string;
    status: string;
    result: Record<string, unknown> | null;
    idempotencyKey: string;
  } | null;
};
