import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

const commentSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON: cleanJson },
);

// "Comments of this task, oldest first".
commentSchema.index({ orgId: 1, taskId: 1, createdAt: 1 });

export const Comment = model('Comment', commentSchema);
