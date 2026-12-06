'use client';

import {
  Building2, ClipboardCheck, FileText, FolderKanban, HardHat, LayoutDashboard, LogOut, Package, ScrollText, Users, UserCog,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { UserAvatar } from '@/components/UserAvatar';
import { navForRole } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';

// Icons live here (not in nav.ts) so the nav data stays plain and easy to test.
const ICONS: Record<string, LucideIcon> = {
  '/dashboard': LayoutDashboard,
  '/projects': FolderKanban,
  '/inventory': Package,
  '/approvals': ClipboardCheck,
  '/contractors': HardHat,
  '/documents': FileText,
  '/users': Users,
  '/organizations': Building2,
  '/audit-logs': ScrollText,
};

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const handleLogout = () => {
    logout();
    router.replace('/login');
  };

  return (
    <aside className="hidden w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
      <div className="flex h-14 items-center gap-2 border-b border-sidebar-border px-5">
        <span className="flex size-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
          <HardHat className="size-5" />
        </span>
        <span className="text-lg font-semibold text-white">SiteManager</span>
      </div>

      <p className="px-5 pb-2 pt-5 text-xs font-medium uppercase tracking-wider text-sidebar-foreground/50">Menu</p>
      <nav className="flex flex-1 flex-col gap-1 px-3">
        {(user ? navForRole(user.role) : []).map(({ href, label }) => {
          const Icon = ICONS[href] ?? UserCog;
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                active
                  ? 'bg-sidebar-primary font-medium text-sidebar-primary-foreground'
                  : 'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
              )}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
      </nav>

      {user && (
        <div className="m-3 flex items-center gap-3 rounded-md border border-sidebar-border bg-sidebar-accent/40 p-3">
          <UserAvatar name={user.name} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user.name}</p>
            <p className="truncate text-xs text-sidebar-foreground/60">{user.role.replace('_', ' ')}</p>
          </div>
          <button type="button" onClick={handleLogout} aria-label="Log out" title="Log out" className="rounded p-1.5 hover:bg-sidebar-accent">
            <LogOut className="size-4" />
          </button>
        </div>
      )}
    </aside>
  );
}
