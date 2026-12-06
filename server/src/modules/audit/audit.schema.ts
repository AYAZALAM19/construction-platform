import { z } from 'zod';
import { AUDIT_ACTIONS } from './auditLog.model';

export const listAuditQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  // Optional filters. action must be a known action, so unknown values give a 400.
  action: z.enum(AUDIT_ACTIONS).optional(),
  resourceType: z.string().trim().min(1).max(50).optional(),
});

export type ListAuditQuery = z.infer<typeof listAuditQuery>;
