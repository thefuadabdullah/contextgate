import {
  OrganizationRole,
  type OrganizationRole as Role,
} from "./roles";

export type ApprovalRuleInput = {
  id: string;
  name: string;
  toolName: string;
  minAmount: number | null;
  maxAmount: number | null;
  requiredRole: string;
  priority: number;
  enabled: boolean;
};

export type MatchedApprovalRule = {
  id: string;
  name: string;
  requiredRole: Role;
  autoExecutable: boolean;
};

export function evaluateApprovalRules(input: {
  toolName: string;
  args: Record<string, unknown>;
  rules: ApprovalRuleInput[];
}): MatchedApprovalRule | null {
  const amount =
    typeof input.args.amount === "number" ? input.args.amount : undefined;
  const candidates = input.rules
    .filter((r) => r.enabled && r.toolName === input.toolName)
    .filter((r) => {
      if (amount === undefined) return true;
      if (r.minAmount != null && amount < r.minAmount) return false;
      if (r.maxAmount != null && amount > r.maxAmount) return false;
      return true;
    })
    .sort((a, b) => a.priority - b.priority);

  const matched = candidates[0];
  if (!matched) return null;

  const requiredRole = matched.requiredRole as Role;
  const autoExecutable =
    requiredRole === OrganizationRole.MEMBER &&
    (amount === undefined || amount <= 100);

  return {
    id: matched.id,
    name: matched.name,
    requiredRole,
    autoExecutable,
  };
}
