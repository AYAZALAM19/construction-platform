import type { ManagedUser } from './users-api';

export const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  PLANNING: 'Planning',
  ACTIVE: 'Active',
  ON_HOLD: 'On hold',
  COMPLETED: 'Completed',
};

export function formatDate(value?: string) {
  return value ? new Date(value).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—';
}

// People who can still be added: active, and not already on the project.
export function availableMembers(users: ManagedUser[], members: { id: string }[]) {
  const taken = new Set(members.map((m) => m.id));
  return users.filter((u) => u.isActive && !taken.has(u.id));
}
