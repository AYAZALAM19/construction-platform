export const ROLES = ['SUPER_ADMIN', 'ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'CONTRACTOR'] as const;
export type Role = (typeof ROLES)[number];

// Who is making the request. Built by the authenticate middleware, never from the body.
export interface AuthContext {
  userId: string;
  orgId: string | null; // null only for SUPER_ADMIN
  role: Role;
}
