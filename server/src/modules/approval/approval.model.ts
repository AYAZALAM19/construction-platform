import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

// INVOICE = a contractor invoice, MILESTONE = sign-off of a finished milestone.
export const APPROVAL_TYPES = ['MATERIAL', 'EXPENSE', 'CHANGE_ORDER', 'INVOICE', 'MILESTONE', 'OTHER'] as const;
export const APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export const DECISIONS = ['APPROVED', 'REJECTED'] as const;

// One entry per decision: who decided, what, why and when. Entries are only ever added.
const historySchema = new Schema(
  {
    reviewer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    decision: { type: String, enum: DECISIONS, required: true },
    comment: { type: String, required: true, trim: true },
    at: { type: Date, required: true, default: Date.now },
  },
  // Own toJSON on purpose: otherwise the parent's cleanJson would add an "id: undefined" here.
  { _id: false, toJSON: { versionKey: false } },
);

const approvalSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    type: { type: String, enum: APPROVAL_TYPES, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    amount: { type: Number, min: 0 },
    status: { type: String, enum: APPROVAL_STATUSES, default: 'PENDING' },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    history: { type: [historySchema], default: [] },
    decidedAt: Date,
  },
  { timestamps: true, toJSON: cleanJson },
);

// "Approvals of this org, filtered by status, newest first" is the main query.
approvalSchema.index({ orgId: 1, status: 1, createdAt: -1 });

export const Approval = model('Approval', approvalSchema);
