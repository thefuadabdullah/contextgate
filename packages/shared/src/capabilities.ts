import { OrganizationRole, type OrganizationRole as Role } from "./roles";

export const Capability = {
  ORGANIZATION_MANAGE: "organization.manage",
  WORKSPACE_MANAGE: "workspace.manage",
  MEMBER_INVITE: "member.invite",
  MEMBER_MANAGE: "member.manage",
  DOCUMENT_UPLOAD: "document.upload",
  DOCUMENT_READ: "document.read",
  DOCUMENT_MANAGE: "document.manage",
  ASSISTANT_QUERY: "assistant.query",
  ACTION_REQUEST: "action.request",
  APPROVAL_REVIEW: "approval.review",
  TRACE_READ_OWN: "trace.read.own",
  TRACE_READ_ALL: "trace.read.all",
  AUDIT_READ: "audit.read",
  USAGE_READ: "usage.read",
  TOOL_MANAGE: "tool.manage",
} as const;

export type Capability = (typeof Capability)[keyof typeof Capability];

const ROLE_CAPABILITIES: Record<Role, readonly Capability[]> = {
  OWNER: Object.values(Capability),
  ADMIN: [
    Capability.WORKSPACE_MANAGE,
    Capability.MEMBER_INVITE,
    Capability.MEMBER_MANAGE,
    Capability.DOCUMENT_UPLOAD,
    Capability.DOCUMENT_READ,
    Capability.DOCUMENT_MANAGE,
    Capability.ASSISTANT_QUERY,
    Capability.ACTION_REQUEST,
    Capability.APPROVAL_REVIEW,
    Capability.TRACE_READ_OWN,
    Capability.TRACE_READ_ALL,
    Capability.AUDIT_READ,
    Capability.USAGE_READ,
    Capability.TOOL_MANAGE,
  ],
  APPROVER: [
    Capability.DOCUMENT_READ,
    Capability.ASSISTANT_QUERY,
    Capability.ACTION_REQUEST,
    Capability.APPROVAL_REVIEW,
    Capability.TRACE_READ_OWN,
  ],
  MEMBER: [
    Capability.DOCUMENT_READ,
    Capability.ASSISTANT_QUERY,
    Capability.ACTION_REQUEST,
    Capability.TRACE_READ_OWN,
  ],
  VIEWER: [
    Capability.DOCUMENT_READ,
    Capability.TRACE_READ_OWN,
    Capability.TRACE_READ_ALL,
    Capability.AUDIT_READ,
    Capability.USAGE_READ,
  ],
};

export function capabilitiesForRole(role: Role): readonly Capability[] {
  return ROLE_CAPABILITIES[role];
}

export function hasCapability(role: Role, capability: Capability): boolean {
  return ROLE_CAPABILITIES[role].includes(capability);
}

export function hasAnyCapability(
  role: Role,
  capabilities: readonly Capability[],
): boolean {
  return capabilities.some((c) => hasCapability(role, c));
}

export { OrganizationRole };
