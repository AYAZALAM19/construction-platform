import { api } from './api';

export interface AuditEntry {
  id: string;
  orgId: string | null;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  createdAt: string;
}

export interface AuditPage {
  items: AuditEntry[];
  total: number;
  page: number;
  limit: number;
}

export interface AuditQuery {
  page: number;
  limit: number;
  action?: string;
}

export async function fetchAuditLogs({ page, limit, action }: AuditQuery) {
  // The filter is sent only when one is chosen.
  const params = action ? { page, limit, action } : { page, limit };
  const { data } = await api.get<AuditPage>('/audit-logs', { params });
  return data;
}
