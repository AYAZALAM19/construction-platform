'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { RealtimeSync } from '@/components/RealtimeSync';
import { fetchMe } from '@/lib/auth-api';
import { canAccess } from '@/lib/permissions';
import { useAuthStore } from '@/stores/auth.store';

// After a page reload the store only has the token (from the cookie), not the user.
// This loads the user once, then renders the page only if their role may open it.
export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { token, user, setUser, logout, syncWithCookie } = useAuthStore();

  // When the user comes back to this tab, check that the cookie still belongs to the same
  // person. If another tab changed it, drop cached data of the old user and follow the cookie.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'hidden') return;
      if (!syncWithCookie()) return;
      queryClient.clear();
      if (!useAuthStore.getState().token) router.replace('/login');
    };
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [syncWithCookie, queryClient, router]);

  useEffect(() => {
    if (!token || user) return;
    fetchMe()
      .then(setUser)
      .catch(() => {
        logout();
        router.replace('/login');
      });
  }, [token, user, setUser, logout, router]);

  if (!user) return <p className="text-slate-500">Loading…</p>;

  if (!canAccess(user.role, pathname)) {
    return (
      <>
        <h1 className="text-2xl font-semibold">No access</h1>
        <p className="mt-2 text-slate-500">Your role ({user.role}) cannot open this page.</p>
      </>
    );
  }

  return (
    <>
      <RealtimeSync />
      {children}
    </>
  );
}
