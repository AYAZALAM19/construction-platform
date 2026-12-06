import type { ClientSession, Types } from 'mongoose';
import type { AuthContext } from '../../lib/roles';
import { tenantFilter } from '../../lib/tenant';
import { AuditLog, type AuditAction } from './auditLog.model';

interface Entry {
  actorId: string;
  orgId: string | null;
  action: AuditAction;
  resourceType: string;
  resourceId: Types.ObjectId | string;
}

// Pass a session to make the audit entry part of the same transaction as the action.
export async function recordAudit(entry: Entry, session?: ClientSession) {
  await AuditLog.create([entry], { session });
}

export async function listAuditLogs(
  auth: AuthContext,
  page: number,
  limit: number,
  filters: { action?: string; resourceType?: string } = {},
) {
  // Filters are added first, then the tenant filter, so a filter can never widen the org scope.
  const wanted = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined));
  const filter = tenantFilter(auth, wanted);
  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    AuditLog.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}
