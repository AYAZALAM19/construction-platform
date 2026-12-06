import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

export const AUDIT_ACTIONS = [
  'LOGIN',
  'ORGANIZATION_CREATED',
  'USER_CREATED',
  'USER_UPDATED',
  'PROJECT_CREATED',
  'PROJECT_UPDATED',
  'PROJECT_MEMBER_ADDED',
  'PROJECT_MEMBER_REMOVED',
  'TASK_CREATED',
  'TASK_UPDATED',
  'TASK_STATUS_CHANGED',
  'TASK_DELETED',
  'INVENTORY_ITEM_CREATED',
  'INVENTORY_ITEM_UPDATED',
  'INVENTORY_RESTOCKED',
  'INVENTORY_ALLOCATED',
  'APPROVAL_REQUESTED',
  'APPROVAL_APPROVED',
  'APPROVAL_REJECTED',
  'CONTRACTOR_CREATED',
  'CONTRACTOR_UPDATED',
  'DOCUMENT_CREATED',
  'DOCUMENT_DELETED',
  'MILESTONE_ADDED',
  'MILESTONE_UPDATED',
  'EXPENSE_RECORDED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

const auditLogSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, default: null, index: true },
    actorId: { type: Schema.Types.ObjectId, required: true },
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: { type: Schema.Types.ObjectId, required: true },
  },
  // Only createdAt: an audit entry is never updated.
  { timestamps: { createdAt: true, updatedAt: false }, toJSON: cleanJson },
);

export const AuditLog = model('AuditLog', auditLogSchema);
