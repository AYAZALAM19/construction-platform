import type { AuthContext } from '../../lib/roles';
import { tenantFilter } from '../../lib/tenant';
import { Approval } from '../approval/approval.model';
import { Contractor } from '../contractor/contractor.model';
import { budgetNumbers, spendingByProject } from '../expense/expense.service';
import { InventoryItem } from '../inventory/inventoryItem.model';
import { PROJECT_STATUSES, Project } from '../project/project.model';
import { findVisibleProject, visibleProjectFilter } from '../project/project.service';
import { TASK_STATUSES, Task } from '../task/task.model';

// Turns ['A','B'] and a counting function into { A: n, B: m } (zero when nothing matches).
async function countBy<T extends string>(keys: readonly T[], count: (key: T) => Promise<number>) {
  const counts = await Promise.all(keys.map(count));
  return Object.fromEntries(keys.map((key, i) => [key, counts[i]])) as Record<T, number>;
}

// One call for the whole dashboard. Every query goes through the tenant helpers, so a user
// only ever counts their own organization (SUPER_ADMIN counts all). A CONTRACTOR only counts
// projects they are assigned to (and the tasks inside them), and never sees money.
// With a projectId, every number is narrowed to that one project (404 if it is not visible).
export async function getDashboardStats(auth: AuthContext, projectId?: string) {
  if (projectId) await findVisibleProject(auth, projectId);
  const projectScope = projectId ? { _id: projectId } : {};

  const projects = await Project.find(visibleProjectFilter(auth, projectScope)).select('name status budget milestones').lean();
  const visibleProjectIds = projects.map((p) => p._id);
  const taskScope = { projectId: { $in: visibleProjectIds } };
  const isContractor = auth.role === 'CONTRACTOR';
  const projectOnly = projectId ? { projectId } : {};
  const now = new Date();

  const [projectsByStatus, tasksByStatus, overdueTasks, pendingApprovals, materialRequests, lowStockItems, contractors, spending] =
    await Promise.all([
      countBy(PROJECT_STATUSES, async (status) => projects.filter((p) => p.status === status).length),
      countBy(TASK_STATUSES, (status) => Task.countDocuments(tenantFilter(auth, { ...taskScope, status }))),
      // Overdue = has a due date in the past and is not finished yet.
      Task.countDocuments(tenantFilter(auth, { ...taskScope, status: { $ne: 'DONE' }, dueDate: { $lt: now } })),
      // Contractors cannot use approvals or inventory, so for them these are simply 0.
      isContractor ? 0 : Approval.countDocuments(tenantFilter(auth, { ...projectOnly, status: 'PENDING' })),
      isContractor ? 0 : Approval.countDocuments(tenantFilter(auth, { ...projectOnly, status: 'PENDING', type: 'MATERIAL' })),
      // "Low" = quantity is at or below the item's own threshold (items without a threshold never count).
      isContractor
        ? 0
        : InventoryItem.countDocuments(
            tenantFilter(auth, { lowStockThreshold: { $exists: true }, $expr: { $lte: ['$quantity', '$lowStockThreshold'] } }),
          ),
      isContractor ? 0 : Contractor.countDocuments(tenantFilter(auth, projectId ? { projectIds: projectId } : {})),
      isContractor ? new Map() : spendingByProject(auth, visibleProjectIds),
    ]);

  const tasksTotal = Object.values(tasksByStatus).reduce((a, b) => a + b, 0);
  const delayedMilestones = projects.reduce(
    (sum, p) => sum + (p.milestones ?? []).filter((m) => m.status !== 'COMPLETED' && m.dueDate < now).length,
    0,
  );

  // Budget utilization of each project, so the dashboard can highlight the ones over budget.
  const projectBudgets = isContractor
    ? []
    : projects.map((p) => ({
        projectId: String(p._id),
        name: p.name,
        ...budgetNumbers(p.budget ?? 0, spending.get(String(p._id))?.total ?? 0),
      }));

  const totals = {
    projects: projects.length,
    activeProjects: projectsByStatus.ACTIVE,
    contractors,
    pendingTasks: tasksTotal - tasksByStatus.DONE,
    delayedMilestones,
    materialRequests,
    budget: projectBudgets.reduce((sum, p) => sum + p.budget, 0),
    expenses: projectBudgets.reduce((sum, p) => sum + p.spent, 0),
    progressPercent: tasksTotal === 0 ? 0 : Math.round((tasksByStatus.DONE / tasksTotal) * 100),
  };

  return { totals, projectBudgets, projectsByStatus, tasksByStatus, overdueTasks, pendingApprovals, lowStockItems };
}
