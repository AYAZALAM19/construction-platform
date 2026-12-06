import type { Role } from '@/stores/auth.store';
import type { ManagedUser } from './users-api';

// Matches the API: only these roles can create, edit and assign contractors.
// SUPER_ADMIN and SITE_ENGINEER can read only.
export function canManageContractors(role: Role) {
  return role === 'ORG_ADMIN' || role === 'PROJECT_MANAGER';
}

// Users that can be linked to a contractor company: active CONTRACTOR users who are not
// linked to another company yet. `keepUserId` keeps the user of the record being edited.
export function linkableUsers(users: ManagedUser[], contractors: { userId: string | null }[], keepUserId?: string | null) {
  const taken = new Set(contractors.map((c) => c.userId).filter(Boolean));
  return users.filter((u) => u.role === 'CONTRACTOR' && u.isActive && (u.id === keepUserId || !taken.has(u.id)));
}

// Project ids -> names (unknown ids are skipped), for showing assigned projects.
export function projectNames(ids: string[], projects: { id: string; name: string }[]) {
  const byId = new Map(projects.map((p) => [p.id, p.name]));
  return ids.map((id) => byId.get(id)).filter((name): name is string => !!name);
}

export const TRADES = ['Electrical', 'Plumbing', 'Masonry', 'Carpentry', 'Painting', 'HVAC', 'Steel work', 'Civil'];
