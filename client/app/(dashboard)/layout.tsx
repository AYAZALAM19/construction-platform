import type { ReactNode } from 'react';
import { AuthGate } from '@/components/AuthGate';
import { Sidebar } from '@/components/Sidebar';

// "(dashboard)" is a route group: it shares this layout without appearing in the URL.
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 p-8">
        <AuthGate>{children}</AuthGate>
      </main>
    </div>
  );
}
