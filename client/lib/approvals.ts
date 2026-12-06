import type { Role } from '@/stores/auth.store';
import type { Approval, ApprovalStatus, ApprovalType } from './approvals-api';

export const TYPE_LABELS: Record<ApprovalType, string> = {
  MATERIAL: 'Material',
  EXPENSE: 'Expense',
  CHANGE_ORDER: 'Change order',
  INVOICE: 'Contractor invoice',
  MILESTONE: 'Milestone sign-off',
  OTHER: 'Other',
};

export const STATUS_LABELS: Record<ApprovalStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

export type Tab = ApprovalStatus | 'ALL';
export const TAB_LABELS: Record<Tab, string> = { ...STATUS_LABELS, ALL: 'All' };

// These mirror the API rules, only to hide buttons. The server still enforces every rule.
export function canRequestApproval(role: Role) {
  return role === 'ORG_ADMIN' || role === 'PROJECT_MANAGER' || role === 'SITE_ENGINEER' || role === 'CONTRACTOR';
}

export function canReviewApprovals(role: Role) {
  return role === 'ORG_ADMIN' || role === 'PROJECT_MANAGER';
}

// Reviewer role + still pending + not their own request.
export function canDecide(user: { id: string; role: Role } | null, approval: Approval) {
  if (!user || !canReviewApprovals(user.role)) return false;
  return approval.status === 'PENDING' && approval.requestedBy?.id !== user.id;
}

export function filterByTab(items: Approval[], tab: Tab) {
  return tab === 'ALL' ? items : items.filter((a) => a.status === tab);
}

export function countByTab(items: Approval[]): Record<Tab, number> {
  const counts: Record<Tab, number> = { PENDING: 0, APPROVED: 0, REJECTED: 0, ALL: items.length };
  for (const a of items) counts[a.status] += 1;
  return counts;
}

export function formatAmount(amount?: number) {
  if (amount === undefined || amount === null) return '—';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
}

export function formatDateTime(value: string) {
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}
