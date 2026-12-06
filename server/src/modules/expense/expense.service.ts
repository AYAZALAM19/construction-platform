import { Types } from 'mongoose';
import type { AuthContext } from '../../lib/roles';
import { createScoped, tenantFilter } from '../../lib/tenant';
import { emitToOrg } from '../../socket/emit';
import { recordAudit } from '../audit/audit.service';
import { findVisibleProject } from '../project/project.service';
import { EXPENSE_CATEGORIES, Expense } from './expense.model';
import type { CreateExpenseInput } from './expense.schema';

export async function createExpense(auth: AuthContext, input: CreateExpenseInput) {
  const project = await findVisibleProject(auth, input.projectId); // 404 for another org's project
  const expense = await createScoped(Expense, auth, { ...input, projectId: project._id, createdBy: auth.userId });
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'EXPENSE_RECORDED', resourceType: 'Expense', resourceId: expense._id,
  });
  emitToOrg(auth.orgId, 'project:updated', { id: project.id });
  return expense;
}

export function listExpenses(auth: AuthContext, projectId?: string) {
  return Expense.find(tenantFilter(auth, projectId ? { projectId } : {})).sort({ spentOn: -1, _id: -1 });
}

// Spending per project in one aggregation: { projectId -> { total, MATERIAL: n, ... } }.
export async function spendingByProject(auth: AuthContext, projectIds: Types.ObjectId[]) {
  // Unlike find(), aggregate() does not turn strings into ObjectIds, so convert the org id by hand.
  const match = tenantFilter(auth, { projectId: { $in: projectIds } });
  if (match.orgId) match.orgId = new Types.ObjectId(String(match.orgId));
  const rows = await Expense.aggregate<{ _id: { projectId: Types.ObjectId; category: string }; total: number }>([
    { $match: match },
    { $group: { _id: { projectId: '$projectId', category: '$category' }, total: { $sum: '$amount' } } },
  ]);
  const result = new Map<string, { total: number; byCategory: Record<string, number> }>();
  for (const row of rows) {
    const key = String(row._id.projectId);
    const entry = result.get(key) ?? { total: 0, byCategory: {} };
    entry.total += row.total;
    entry.byCategory[row._id.category] = row.total;
    result.set(key, entry);
  }
  return result;
}

// Budget compared with spending. A project with no budget (0) is never "over budget".
export function budgetNumbers(budget: number, spent: number) {
  return {
    budget,
    spent,
    remaining: budget - spent,
    utilization: budget > 0 ? Math.round((spent / budget) * 100) : 0,
    overBudget: budget > 0 && spent > budget,
  };
}

export async function getProjectBudget(auth: AuthContext, projectId: string) {
  const project = await findVisibleProject(auth, projectId);
  const spending = (await spendingByProject(auth, [project._id])).get(project.id);
  const byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, spending?.byCategory[c] ?? 0]));
  return { ...budgetNumbers(project.budget ?? 0, spending?.total ?? 0), byCategory };
}
