'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { navForRole } from '@/lib/permissions';
import { useAuthStore } from '@/stores/auth.store';

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const logout = useAuthStore((state) => state.logout);
  const user = useAuthStore((state) => state.user);

  const handleLogout = () => {
    logout();
    router.replace('/login');
  };

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-slate-200 bg-white p-4">
      <p className="font-semibold">Site Manager</p>
      {user && (
        <p className="mb-4 mt-1 text-xs text-slate-500">
          {user.name}
          <br />
          {user.role}
        </p>
      )}
      <nav className="flex flex-1 flex-col gap-1">
        {(user ? navForRole(user.role) : []).map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            className={`rounded px-3 py-2 text-sm ${
              pathname.startsWith(href) ? 'bg-slate-900 text-white' : 'hover:bg-slate-100'
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>
      <button
        type="button"
        onClick={handleLogout}
        className="rounded px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50"
      >
        Log out
      </button>
    </aside>
  );
}
