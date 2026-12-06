import { api } from './api';
import type { BudgetRow } from './dashboard';
import type { ProjectStatus } from './projects';
import type { TaskStatus } from './tasks';

export interface DashboardTotals {
  projects: number;
  activeProjects: number;
  contractors: number;
  pendingTasks: number;
  delayedMilestones: number;
  materialRequests: number;
  budget: number;
  expenses: number;
  progressPercent: number;
}

export interface DashboardStats {
  totals: DashboardTotals;
  projectBudgets: BudgetRow[];
  projectsByStatus: Record<ProjectStatus, number>;
  tasksByStatus: Record<TaskStatus, number>;
  overdueTasks: number;
  pendingApprovals: number;
  lowStockItems: number;
}

export async function fetchDashboardStats(projectId?: string) {
  const { data } = await api.get<DashboardStats>('/dashboard/stats', projectId ? { params: { projectId } } : undefined);
  return data;
}
