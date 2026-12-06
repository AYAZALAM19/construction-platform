import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

export const AUDIT_ACTIONS = ['LOGIN', 'ORGANIZATION_CREATED', 'USER_CREATED', 'USER_UPDATED'] as const;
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
