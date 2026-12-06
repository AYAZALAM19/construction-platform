import axios from 'axios';
import type { Role } from '@/stores/auth.store';

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const COLUMN_LABELS: Record<TaskStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  BLOCKED: 'Blocked',
  DONE: 'Done',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' };

export interface Task {
  id: string;
  orgId: string;
  projectId: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  dueDate?: string;
  dependencies: string[]; // ids of tasks that must be DONE first
  position: number; // order inside a column, smaller = higher up
  version: number; // sent back on every update; the server rejects a stale one with 409
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// ---------- ordering ----------

const STEP = 1000;

// Position for a card dropped between two neighbours. Using the midpoint means we only
// ever change ONE task when a card moves, instead of renumbering the whole column.
export function positionBetween(before?: number, after?: number): number {
  if (before !== undefined && after !== undefined) return (before + after) / 2;
  if (before !== undefined) return before + STEP; // dropped at the end
  if (after !== undefined) return after - STEP; // dropped at the top
  return STEP; // empty column
}

// `column` is the target column WITHOUT the dragged card, sorted by position.
// `index` is the slot the card was dropped into (0 = top).
export function dropPosition(column: Task[], index: number): number {
  return positionBetween(column[index - 1]?.position, column[index]?.position);
}

// { TODO: [...], IN_PROGRESS: [...], ... } with every column sorted by position.
export function groupByStatus(tasks: Task[]): Record<TaskStatus, Task[]> {
  const grouped = { TODO: [], IN_PROGRESS: [], BLOCKED: [], DONE: [] } as Record<TaskStatus, Task[]>;
  for (const task of tasks) grouped[task.status].push(task);
  for (const status of TASK_STATUSES) grouped[status].sort((a, b) => a.position - b.position);
  return grouped;
}

// Returns a NEW list where one task has a new status and position (used for the optimistic update).
export function moveTaskInList(tasks: Task[], id: string, status: TaskStatus, position: number): Task[] {
  return tasks.map((t) => (t.id === id ? { ...t, status, position } : t));
}

// ---------- dependencies ----------

// How many of this task's dependencies are not DONE yet. A dependency missing from the list is ignored.
export function blockedByCount(task: Task, allTasks: Task[]): number {
  return task.dependencies.filter((depId) => {
    const dep = allTasks.find((t) => t.id === depId);
    return dep !== undefined && dep.status !== 'DONE';
  }).length;
}

// Tasks that can be picked as a dependency: not itself, and not one that already depends on it
// (that would be an obvious loop). The server still checks every kind of loop.
export function availableDependencies(allTasks: Task[], taskId?: string): Task[] {
  if (!taskId) return allTasks;
  return allTasks.filter((t) => t.id !== taskId && !t.dependencies.includes(taskId));
}

// ---------- permissions (the API enforces the same rules; this only hides buttons) ----------

export function canCreateTask(role: Role): boolean {
  return role === 'ORG_ADMIN' || role === 'PROJECT_MANAGER' || role === 'SITE_ENGINEER';
}

// A contractor may only move tasks assigned to them. SUPER_ADMIN has no organization, so is read-only.
export function canDragTask(role: Role, userId: string, task: Task): boolean {
  if (role === 'CONTRACTOR') return task.assigneeId === userId;
  return canCreateTask(role);
}

// ---------- errors ----------

// The API sends { error: { code, message } }; we branch on the code (e.g. VERSION_CONFLICT).
export function getApiErrorCode(err: unknown): string | undefined {
  if (!axios.isAxiosError(err)) return undefined;
  const code = err.response?.data?.error?.code;
  return typeof code === 'string' ? code : undefined;
}
