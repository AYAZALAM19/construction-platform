'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { queryKeysForEvent, REALTIME_EVENTS } from '@/lib/realtime';
import { connectSocket, disconnectSocket } from '@/lib/socket';
import { useAuthStore } from '@/stores/auth.store';

// Renders nothing. While logged in it listens to the server and tells TanStack Query
// which cached data is now stale, so every open page refreshes itself without a reload.
export function RealtimeSync() {
  const token = useAuthStore((state) => state.token);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!token) {
      disconnectSocket(); // logged out
      return;
    }
    const socket = connectSocket(token);
    const handlers = REALTIME_EVENTS.map((event) => {
      const handler = () => {
        // Invalidate by prefix: ['projects'] also matches ['projects', 'ACTIVE'].
        for (const queryKey of queryKeysForEvent(event)) queryClient.invalidateQueries({ queryKey });
      };
      socket.on(event, handler);
      return [event, handler] as const;
    });
    return () => handlers.forEach(([event, handler]) => socket.off(event, handler));
  }, [token, queryClient]);

  return null;
}
