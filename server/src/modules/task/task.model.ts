import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'] as const;
export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

const taskSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    status: { type: String, enum: TASK_STATUSES, default: 'TODO' },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'MEDIUM' },
    assigneeId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    dueDate: Date,
    // Tasks that must be DONE before this one can be DONE.
    dependencies: [{ type: Schema.Types.ObjectId, ref: 'Task' }],
    // Order inside a column. Spaced by 1000 so a card dropped between two others can take the middle value.
    position: { type: Number, default: 0 },
    // Optimistic concurrency: every update must name the version it saw, and the database bumps it.
    // (Our own field, not Mongoose's __v, so we fully control when it changes.)
    version: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, toJSON: cleanJson },
);

// "Tasks of this project, grouped by column, in order".
taskSchema.index({ orgId: 1, projectId: 1, status: 1, position: 1 });

export const Task = model('Task', taskSchema);
