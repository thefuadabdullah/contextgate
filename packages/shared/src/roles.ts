export const OrganizationRole = {
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  APPROVER: "APPROVER",
  MEMBER: "MEMBER",
  VIEWER: "VIEWER",
} as const;

export type OrganizationRole =
  (typeof OrganizationRole)[keyof typeof OrganizationRole];

export const ROLE_RANK: Record<OrganizationRole, number> = {
  OWNER: 100,
  ADMIN: 80,
  APPROVER: 60,
  MEMBER: 40,
  VIEWER: 20,
};

export function roleAtLeast(
  role: OrganizationRole,
  minimum: OrganizationRole,
): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}
