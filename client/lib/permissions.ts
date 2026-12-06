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

// Matches the API: only these roles can create or edit projects and manage their members.
export function canManageProjects(role: Role) {
  return role === 'ORG_ADMIN' || role === 'PROJECT_MANAGER';
}

// Budgets and expenses: the API only serves them to these two roles.
export function canSeeMoney(role: Role) {
  return role === 'ORG_ADMIN' || role === 'PROJECT_MANAGER';
}
