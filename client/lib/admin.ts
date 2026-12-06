import type { Role } from '@/stores/auth.store';

// Roles an admin can give to a new user. SUPER_ADMIN is missing on purpose: the API refuses it too.
export const ASSIGNABLE_ROLES = ['ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'CONTRACTOR'] as const;

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Super admin',
  ORG_ADMIN: 'Org admin',
  PROJECT_MANAGER: 'Project manager',
  SITE_ENGINEER: 'Site engineer',
  CONTRACTOR: 'Contractor',
};

// Same actions as the server's AUDIT_ACTIONS; used for the filter dropdown.
export const AUDIT_ACTIONS = [
  'LOGIN', 'ORGANIZATION_CREATED', 'USER_CREATED', 'USER_UPDATED',
  'PROJECT_CREATED', 'PROJECT_UPDATED', 'PROJECT_MEMBER_ADDED', 'PROJECT_MEMBER_REMOVED',
  'TASK_CREATED', 'TASK_UPDATED', 'TASK_STATUS_CHANGED', 'TASK_DELETED',
  'INVENTORY_ITEM_CREATED', 'INVENTORY_ITEM_UPDATED', 'INVENTORY_RESTOCKED', 'INVENTORY_ALLOCATED',
  'APPROVAL_REQUESTED', 'APPROVAL_APPROVED', 'APPROVAL_REJECTED',
  'CONTRACTOR_CREATED', 'CONTRACTOR_UPDATED', 'DOCUMENT_CREATED', 'DOCUMENT_DELETED',
] as const;

// These only decide what the UI shows. The API enforces the same rules on its own.
export const canManageUsers = (role: Role) => role === 'ORG_ADMIN';
export const canCreateOrganization = (role: Role) => role === 'SUPER_ADMIN';
export const canViewAuditLogs = (role: Role) => role === 'ORG_ADMIN' || role === 'SUPER_ADMIN';

export const isOwnRow = (rowUserId: string, currentUserId?: string) => rowUserId === currentUserId;

export const shortId = (id: string) => id.slice(-6);

// Shows the person's name if we know them, otherwise a short id.
export function actorLabel(actorId: string, users: { id: string; name: string }[]) {
  return users.find((u) => u.id === actorId)?.name ?? `User …${shortId(actorId)}`;
}

// "PROJECT_MEMBER_ADDED" -> "Project member added"
export function actionLabel(action: string) {
  const text = action.toLowerCase().replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const totalPages = (total: number, limit: number) => Math.max(1, Math.ceil(total / limit));

export const formatDateTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
