import { api } from './api';
import type { Task, TaskPriority, TaskStatus } from './tasks';

export interface CreateTaskInput {
  projectId: string;
  title: string;
  description?: string;
  priority?: TaskPriority;
  assigneeId?: string | null;
  dueDate?: string;
  dependencies?: string[];
}

// `version` is required: it is the version of the task we last saw (optimistic concurrency).
export interface UpdateTaskInput {
  version: number;
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeId?: string | null;
  dueDate?: string;
  dependencies?: string[];
  position?: number;
}

export async function fetchTasks(projectId: string) {
  const { data } = await api.get<{ items: Task[] }>('/tasks', { params: { projectId } });
  return data.items;
}

export async function fetchTask(id: string) {
  const { data } = await api.get<{ task: Task }>(`/tasks/${id}`);
  return data.task;
}

export async function createTask(input: CreateTaskInput) {
  const { data } = await api.post<{ task: Task }>('/tasks', input);
  return data.task;
}

export async function updateTask(id: string, input: UpdateTaskInput) {
  const { data } = await api.patch<{ task: Task }>(`/tasks/${id}`, input);
  return data.task;
}
