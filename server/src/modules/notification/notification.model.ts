import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

export const NOTIFICATION_TYPES = [
  'TASK_ASSIGNED',
  'COMMENT_ADDED',
  'APPROVAL_REQUESTED',
  'APPROVAL_DECIDED',
  'PROJECT_MEMBER_ADDED',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

// One message for ONE user. readAt is empty until the user opens it.
const notificationSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    message: { type: String, required: true },
    link: String, // page of the app to open, for example /approvals
    readAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON: cleanJson },
);

// "My notifications, newest first" and "how many unread".
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, readAt: 1 });

export const Notification = model('Notification', notificationSchema);
