import { isValidObjectId } from 'mongoose';
import { AppError } from '../../lib/AppError';
import type { AuthContext } from '../../lib/roles';
import { emitToUser } from '../../socket/emit';
import { Notification, type NotificationType } from './notification.model';

interface Message {
  type: NotificationType;
  message: string;
  link?: string;
}

// Called by other modules after something happened. The author of the action is never told
// about their own action, and a failure here must never break the action itself.
export async function notifyUsers(orgId: string | null, userIds: (string | null | undefined)[], actorId: string, message: Message) {
  try {
    const targets = [...new Set(userIds.filter((id): id is string => !!id && id !== actorId))];
    if (!orgId || targets.length === 0) return;
    const created = await Notification.insertMany(targets.map((userId) => ({ ...message, orgId, userId })));
    created.forEach((n) => emitToUser(String(n.userId), 'notification:created', { id: n.id }));
  } catch (err) {
    console.error('notification failed:', err);
  }
}

// Notifications always belong to the logged-in user: the filter is userId from the token.
export async function listMyNotifications(auth: AuthContext, unreadOnly: boolean, limit: number) {
  const mine = { userId: auth.userId };
  const [items, unreadCount] = await Promise.all([
    Notification.find(unreadOnly ? { ...mine, readAt: { $exists: false } } : mine).sort({ createdAt: -1, _id: -1 }).limit(limit),
    Notification.countDocuments({ ...mine, readAt: { $exists: false } }),
  ]);
  return { items, unreadCount };
}

export async function markRead(auth: AuthContext, id: string) {
  // 404 for a missing id and for somebody else's notification: the id cannot be probed.
  const notification = isValidObjectId(id)
    ? await Notification.findOneAndUpdate({ _id: id, userId: auth.userId }, { $set: { readAt: new Date() } }, { returnDocument: 'after' })
    : null;
  if (!notification) throw new AppError(404, 'NOT_FOUND', 'Not found');
  return notification;
}

export async function markAllRead(auth: AuthContext) {
  await Notification.updateMany({ userId: auth.userId, readAt: { $exists: false } }, { $set: { readAt: new Date() } });
}
