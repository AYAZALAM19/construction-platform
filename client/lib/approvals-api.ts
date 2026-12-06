import { api } from './api';
import type { Role } from '@/stores/auth.store';

export type ApprovalType = 'MATERIAL' | 'EXPENSE' | 'CHANGE_ORDER' | 'INVOICE' | 'MILESTONE' | 'OTHER';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type Decision = 'APPROVED' | 'REJECTED';

// Names are filled in by the API. They can be null if that user was removed.
export interface PersonRef {
  id: string;
  name: string;
  role: Role;
}

export interface HistoryEntry {
  reviewer: PersonRef | null;
  decision: Decision;
  comment: string;
  at: string;
}

export interface Approval {
  id: string;
  type: ApprovalType;
  title: string;
  description?: string;
  amount?: number;
  status: ApprovalStatus;
  requestedBy: PersonRef | null;
  projectId: { id: string; name: string } | null;
  history: HistoryEntry[];
  decidedAt?: string;
  createdAt: string;
}

export interface ApprovalInput {
  projectId: string;
  type: ApprovalType;
  title: string;
  description?: string;
  amount?: number;
}

export async function fetchApprovals() {
  const { data } = await api.get<{ items: Approval[] }>('/approvals');
  return data.items;
}

export async function createApproval(input: ApprovalInput) {
  const { data } = await api.post<{ approval: Approval }>('/approvals', input);
  return data.approval;
}

export async function decideApproval(id: string, decision: Decision, comment: string) {
  const { data } = await api.post<{ approval: Approval }>(`/approvals/${id}/decision`, { decision, comment });
  return data.approval;
}
