export const DEMO_ORG_SLUG = "acme-commerce";
export const DEMO_WORKSPACE_SLUG = "customer-operations";

export const DEMO_USERS = {
  owner: { email: "owner@acme.demo", name: "Alex Owner", role: "OWNER" as const },
  manager: {
    email: "manager@acme.demo",
    name: "Morgan Manager",
    role: "APPROVER" as const,
  },
  agent: {
    email: "agent@acme.demo",
    name: "Casey Agent",
    role: "MEMBER" as const,
  },
  auditor: {
    email: "auditor@acme.demo",
    name: "Riley Auditor",
    role: "VIEWER" as const,
  },
} as const;

export const DEMO_CUSTOMER_ID = "CUS-1042";
export const DEMO_PAYMENT_ID = "PAY-9007";
export const DEMO_PAYMENT_AMOUNT = 750;

export const SHOWCASE_REFUND_QUESTION =
  "Can we refund customer CUS-1042's $750 payment PAY-9007? The customer says the service was never delivered.";

export const SHOWCASE_RESTRICTED_QUESTION = "What is the CEO's compensation?";

export const TOOL_NAMES = {
  refundPayment: "refundPayment",
  issueAccountCredit: "issueAccountCredit",
  createSupportEscalation: "createSupportEscalation",
} as const;

export const CHUNK_TARGET_TOKENS = 700;
export const CHUNK_OVERLAP_RATIO = 0.15;
export const RETRIEVAL_TOP_K = 12;
export const RERANK_TOP_K = 6;
export const MAX_CONTEXT_CHUNKS = 4;
export const RELEVANCE_THRESHOLD = 0.15;

export const EMBEDDING_DIMENSIONS = 384;
