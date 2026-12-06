import { api } from './api';

export interface AppNotification {
  id: string;
  type: string;
  message: string;
  link?: string;
  readAt?: string;
  createdAt: string;
}

export async function fetchNotifications(unreadOnly = false) {
  const { data } = await api.get<{ items: AppNotification[]; unreadCount: number }>('/notifications', unreadOnly ? { params: { unread: true } } : undefined);
  return data;
}

export async function markNotificationRead(id: string) {
  const { data } = await api.patch<{ notification: AppNotification }>(`/notifications/${id}/read`);
  return data.notification;
}

export async function markAllNotificationsRead() {
  await api.post('/notifications/read-all');
}
