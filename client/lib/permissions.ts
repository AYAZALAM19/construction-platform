import type { Role } from '@/stores/auth.store';
import { navItems } from './nav';

export function navForRole(role: Role) {
  return navItems.filter((item) => item.roles.includes(role));
}

// True if the role may open this path. Paths that are not in the nav are not restricted here.
export function canAccess(role: Role, pathname: string): boolean {
  const item = navItems.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`));
  return item ? item.roles.includes(role) : true;
}
