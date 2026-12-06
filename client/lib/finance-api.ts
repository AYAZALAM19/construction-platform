import { api } from './api';
import type { ProjectDetail } from './projects-api';

export const EXPENSE_CATEGORIES = ['MATERIAL', 'CONTRACTOR', 'LABOR', 'EQUIPMENT', 'OTHER'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  MATERIAL: 'Material', CONTRACTOR: 'Contractor payment', LABOR: 'Labour', EQUIPMENT: 'Equipment', OTHER: 'Other',
};

export interface Expense {
  id: string;
  projectId: string;
  category: ExpenseCategory;
  amount: number;
  description?: string;
  spentOn: string;
}

export interface BudgetSummary {
  budget: number;
  spent: number;
  remaining: number;
  utilization: number; // percent of the budget already spent
  overBudget: boolean;
  byCategory: Record<ExpenseCategory, number>;
}

export async function fetchBudget(projectId: string) {
  const { data } = await api.get<BudgetSummary>(`/projects/${projectId}/budget`);
  return data;
}

export async function fetchExpenses(projectId?: string) {
  const { data } = await api.get<{ items: Expense[] }>('/expenses', projectId ? { params: { projectId } } : undefined);
  return data.items;
}

export async function addExpense(input: { projectId: string; category: ExpenseCategory; amount: number; description?: string }) {
  const { data } = await api.post<{ expense: Expense }>('/expenses', input);
  return data.expense;
}

export async function addMilestone(projectId: string, input: { title: string; phase?: string; dueDate: string }) {
  const { data } = await api.post<{ project: ProjectDetail }>(`/projects/${projectId}/milestones`, input);
  return data.project;
}

export async function updateMilestone(projectId: string, milestoneId: string, input: { status?: 'PENDING' | 'COMPLETED'; title?: string; dueDate?: string }) {
  const { data } = await api.patch<{ project: ProjectDetail }>(`/projects/${projectId}/milestones/${milestoneId}`, input);
  return data.project;
}
