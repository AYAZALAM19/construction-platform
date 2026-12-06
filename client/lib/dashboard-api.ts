import { api } from './api';
import type { ProjectStatus } from './projects';
import type { TaskStatus } from './tasks';

export interface DashboardStats {
  projectsByStatus: Record<ProjectStatus, number>;
  tasksByStatus: Record<TaskStatus, number>;
  overdueTasks: number;
  pendingApprovals: number;
  lowStockItems: number;
}

export async function fetchDashboardStats() {
  const { data } = await api.get<DashboardStats>('/dashboard/stats');
  return data;
}
