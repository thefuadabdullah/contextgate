import { z } from "zod";

export const PolicyDecisionSchema = z.enum([
  "ALLOW",
  "DENY",
  "REQUIRES_APPROVAL",
  "INSUFFICIENT_EVIDENCE",
  "NOT_APPLICABLE",
]);

export type PolicyDecision = z.infer<typeof PolicyDecisionSchema>;

export const ConfidenceSchema = z.enum(["low", "medium", "high"]);

export const ProposedActionSchema = z.object({
  toolName: z.string().min(1),
  arguments: z.record(z.unknown()),
  reason: z.string().min(1),
});

export const AssistantDecisionSchema = z.object({
  answer: z.string().min(1),
  confidence: ConfidenceSchema,
  evidenceSufficient: z.boolean(),
  citationChunkIds: z.array(z.string()),
  policyDecision: PolicyDecisionSchema,
  decisionSummary: z.string().min(1),
  proposedAction: ProposedActionSchema.nullable(),
});

export type AssistantDecision = z.infer<typeof AssistantDecisionSchema>;

export const CitationSchema = z.object({
  documentId: z.string(),
  documentName: z.string(),
  chunkId: z.string(),
  page: z.number().optional(),
  section: z.string().optional(),
  quote: z.string().optional(),
});

export type Citation = z.infer<typeof CitationSchema>;

export const QueryTypeSchema = z.enum([
  "KNOWLEDGE_QUERY",
  "ACTION_REQUEST",
  "UNSUPPORTED",
]);

export type QueryType = z.infer<typeof QueryTypeSchema>;

export const RefundPaymentArgsSchema = z.object({
  customerId: z.string().min(1),
  paymentId: z.string().min(1),
  amount: z.number().positive(),
  currency: z.string().min(1),
  reason: z.string().min(1),
});

export type RefundPaymentArgs = z.infer<typeof RefundPaymentArgsSchema>;

export const IssueAccountCreditArgsSchema = z.object({
  customerId: z.string().min(1),
  amount: z.number().positive(),
  currency: z.string().min(1),
  reason: z.string().min(1),
});

export const CreateSupportEscalationArgsSchema = z.object({
  customerId: z.string().min(1),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
  summary: z.string().min(1),
});

export const RiskLevelSchema = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
export type RiskLevel = z.infer<typeof RiskLevelSchema>;

export const ApprovalStatusSchema = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "EXPIRED",
  "EXECUTED",
  "EXECUTION_FAILED",
]);

export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

export const AIRunStatusSchema = z.enum([
  "QUEUED",
  "RUNNING",
  "WAITING_FOR_APPROVAL",
  "EXECUTING",
  "COMPLETED",
  "FAILED",
  "REJECTED",
  "CANCELLED",
]);

export type AIRunStatus = z.infer<typeof AIRunStatusSchema>;

export const DocumentStatusSchema = z.enum([
  "UPLOADED",
  "PROCESSING",
  "READY",
  "FAILED",
  "ARCHIVED",
]);

export type DocumentStatus = z.infer<typeof DocumentStatusSchema>;

export const TraceStageSchema = z.enum([
  "REQUEST_RECEIVED",
  "AUTHORIZATION",
  "CLASSIFICATION",
  "RETRIEVAL_STARTED",
  "RETRIEVAL_COMPLETED",
  "RERANKING_COMPLETED",
  "EVIDENCE_SELECTED",
  "MODEL_GENERATION",
  "STRUCTURED_DECISION",
  "TOOL_PROPOSED",
  "APPROVAL_REQUESTED",
  "APPROVAL_DECIDED",
  "TOOL_EXECUTION_STARTED",
  "TOOL_EXECUTION_COMPLETED",
  "FINAL_RESPONSE",
]);

export type TraceStage = z.infer<typeof TraceStageSchema>;

export const EvalCaseSchema = z.object({
  id: z.string(),
  question: z.string(),
  userEmail: z.string().optional(),
  expectedDocumentIds: z.array(z.string()).optional(),
  expectedDecision: PolicyDecisionSchema.optional(),
  expectedTool: z.string().nullable().optional(),
  expectedApproval: z.boolean().optional(),
  forbiddenDocumentIds: z.array(z.string()).optional(),
  expectedAnswerContains: z.array(z.string()).optional(),
  forbiddenAnswerContains: z.array(z.string()).optional(),
});

export type EvalCase = z.infer<typeof EvalCaseSchema>;
