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

// How many projects are in each status, for the dashboard cards.
export function countByStatus(projects: { status: ProjectStatus }[]): Record<ProjectStatus, number> {
  const counts: Record<ProjectStatus, number> = { PLANNING: 0, ACTIVE: 0, ON_HOLD: 0, COMPLETED: 0 };
  for (const p of projects) counts[p.status] += 1;
  return counts;
}

// The "Sort by" choices of the project list: a label key -> what the API is asked for.
export const PROJECT_SORTS = {
  newest: { sort: 'createdAt', order: 'desc' },
  name: { sort: 'name', order: 'asc' },
  budget: { sort: 'budget', order: 'desc' },
  ending: { sort: 'endDate', order: 'asc' },
} as const;
export type ProjectSortKey = keyof typeof PROJECT_SORTS;
export const PROJECT_SORT_LABELS: Record<ProjectSortKey, string> = {
  newest: 'Newest first', name: 'Name A-Z', budget: 'Biggest budget', ending: 'Ending soonest',
};
