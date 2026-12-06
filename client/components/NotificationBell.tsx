'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from '@/lib/notifications-api';
import { cn } from '@/lib/utils';

// The bell in the top bar. The query key starts with "notifications", so a live
// "notification:created" socket event refreshes it without any polling.
export function NotificationBell() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const inbox = useQuery({ queryKey: ['notifications'], queryFn: () => fetchNotifications() });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications'] });
  const readOne = useMutation({ mutationFn: markNotificationRead, onSuccess: refresh });
  const readAll = useMutation({ mutationFn: markAllNotificationsRead, onSuccess: refresh });

  // Close when the user clicks anywhere else.
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const unread = inbox.data?.unreadCount ?? 0;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative flex size-9 items-center justify-center rounded-full hover:bg-muted"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div role="dialog" aria-label="Notifications" className="absolute right-0 z-50 mt-2 w-80 rounded-lg border bg-card shadow-lg">
          <div className="flex items-center justify-between border-b px-3 py-2 text-sm">
            <span className="font-semibold">Notifications</span>
            <button type="button" className="text-xs text-primary hover:underline disabled:opacity-50" disabled={unread === 0} onClick={() => readAll.mutate()}>
              Mark all as read
            </button>
          </div>
          <ul className="max-h-80 divide-y overflow-y-auto">
            {inbox.data?.items.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">You are all caught up.</li>}
            {inbox.data?.items.map((n) => {
              const body = (
                <>
                  <span className={cn('block text-sm', !n.readAt && 'font-medium')}>{n.message}</span>
                  <span className="text-xs text-muted-foreground">{new Date(n.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                </>
              );
              const onClick = () => {
                if (!n.readAt) readOne.mutate(n.id);
                setOpen(false);
              };
              return (
                <li key={n.id} className={cn('px-3 py-2', !n.readAt && 'bg-primary/5')}>
                  {n.link ? <Link href={n.link} onClick={onClick} className="block">{body}</Link> : <button type="button" onClick={onClick} className="block w-full text-left">{body}</button>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
