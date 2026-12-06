'use client';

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
  const { token, user, setUser, logout } = useAuthStore();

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
