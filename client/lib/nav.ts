import type { Role } from '@/stores/auth.store';

const ALL: Role[] = ['SUPER_ADMIN', 'ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'CONTRACTOR'];
const MANAGEMENT: Role[] = ['SUPER_ADMIN', 'ORG_ADMIN', 'PROJECT_MANAGER'];
const ADMINS: Role[] = ['SUPER_ADMIN', 'ORG_ADMIN'];

export interface NavItem {
  href: string;
  label: string;
  roles: Role[]; // who sees this link. The API still enforces permissions on its own.
}

export const navItems: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', roles: ALL },
  { href: '/projects', label: 'Projects', roles: ALL },
  { href: '/inventory', label: 'Inventory', roles: [...MANAGEMENT, 'SITE_ENGINEER'] },
  { href: '/approvals', label: 'Approvals', roles: [...MANAGEMENT, 'SITE_ENGINEER'] },
  { href: '/contractors', label: 'Contractors', roles: MANAGEMENT },
  { href: '/documents', label: 'Documents', roles: ALL },
  { href: '/users', label: 'Users', roles: MANAGEMENT },
  { href: '/organizations', label: 'Organizations', roles: ADMINS },
  { href: '/audit-logs', label: 'Audit logs', roles: ADMINS },
];
