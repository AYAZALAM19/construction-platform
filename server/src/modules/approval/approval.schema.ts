import { z } from 'zod';
import { objectId } from '../project/project.schema';
import { APPROVAL_STATUSES, APPROVAL_TYPES, DECISIONS } from './approval.model';

// z.object drops unknown keys, so orgId, status, requestedBy or history sent by a client are ignored.
export const createApprovalBody = z.object({
  projectId: objectId,
  type: z.enum(APPROVAL_TYPES),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  amount: z.number().nonnegative().optional(),
});

// The comment is required: a decision without a reason is not useful in an audit trail.
export const decisionBody = z.object({
  decision: z.enum(DECISIONS),
  comment: z.string().trim().min(1, 'A comment is required').max(1000),
});

export const listApprovalsQuery = z.object({
  status: z.enum(APPROVAL_STATUSES).optional(),
  projectId: objectId.optional(),
});

export type CreateApprovalInput = z.infer<typeof createApprovalBody>;
export type DecisionInput = z.infer<typeof decisionBody>;
export type ListApprovalsQuery = z.infer<typeof listApprovalsQuery>;
