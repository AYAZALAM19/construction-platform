'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NotificationBell } from '@/components/NotificationBell';
import { Badge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/UserAvatar';
import { navForRole } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';

export function Topbar() {
  const pathname = usePathname();
  const user = useAuthStore((state) => state.user);
  const items = user ? navForRole(user.role) : [];
  const current = items.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`));

  return (
    <header className="border-b bg-card">
      <div className="flex h-14 items-center justify-between px-6">
        <p className="text-sm text-muted-foreground">
          SiteManager <span className="mx-1">/</span> <span className="font-medium text-foreground">{current?.label ?? ''}</span>
        </p>
        {user && (
          <div className="flex items-center gap-3">
            <NotificationBell />
            <Badge variant="secondary">{user.role.replace('_', ' ')}</Badge>
            <span className="hidden text-sm font-medium sm:inline">{user.name}</span>
            <UserAvatar name={user.name} />
          </div>
        )}
      </div>
      {/* Small screens have no sidebar, so the links scroll sideways here. */}
      <nav className="flex gap-1 overflow-x-auto border-t px-3 py-2 md:hidden">
        {items.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            className={cn('whitespace-nowrap rounded-md px-3 py-1.5 text-sm', current?.href === href ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
