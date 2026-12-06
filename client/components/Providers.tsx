'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { useAuthStore } from '@/stores/auth.store';

export function Providers({ children }: { children: ReactNode }) {
  // useState creates one client per browser session, not one per render and not
  // one shared between different users on the server.
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }),
  );
  const hydrate = useAuthStore((state) => state.hydrate);

  useEffect(() => hydrate(), [hydrate]);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster richColors position="top-right" />
    </QueryClientProvider>
  );
}
