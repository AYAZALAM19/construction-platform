import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

export const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED'] as const;

const projectSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    location: { type: String, trim: true },
    status: { type: String, enum: PROJECT_STATUSES, default: 'PLANNING' },
    startDate: Date,
    endDate: Date,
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

export const Project = model('Project', projectSchema);
