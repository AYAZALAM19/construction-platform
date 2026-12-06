import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

export const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED'] as const;

export const MILESTONE_STATUSES = ['PENDING', 'COMPLETED'] as const;

// A checkpoint of the project, grouped by a free-text phase (for example "Foundation").
// A milestone that is past its due date and not COMPLETED counts as delayed.
const milestoneSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    phase: { type: String, trim: true },
    dueDate: { type: Date, required: true },
    status: { type: String, enum: MILESTONE_STATUSES, default: 'PENDING' },
    completedAt: Date,
  },
  { toJSON: cleanJson },
);

const projectSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    location: { type: String, trim: true },
    status: { type: String, enum: PROJECT_STATUSES, default: 'PLANNING' },
    startDate: Date,
    endDate: Date,
    budget: { type: Number, min: 0, default: 0 }, // estimated budget; actual spending lives in Expense
    milestones: [milestoneSchema],
    // People assigned to this project. A CONTRACTOR can only see projects they are in.
    members: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, toJSON: cleanJson },
);

// Most queries are "projects of this org, newest first".
projectSchema.index({ orgId: 1, createdAt: -1 });
// Used for "projects this contractor is assigned to".
projectSchema.index({ orgId: 1, members: 1 });
// Filter by status and sort by name.
projectSchema.index({ orgId: 1, status: 1, createdAt: -1 });
projectSchema.index({ orgId: 1, name: 1 });

export const Project = model('Project', projectSchema);
