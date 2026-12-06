import type { AuthContext } from '../../lib/roles';
import { tenantFilter } from '../../lib/tenant';
import { Approval } from '../approval/approval.model';
import { InventoryItem } from '../inventory/inventoryItem.model';
import { PROJECT_STATUSES, Project } from '../project/project.model';
import { visibleProjectFilter } from '../project/project.service';
import { TASK_STATUSES, Task } from '../task/task.model';

// Turns ['A','B'] and a counting function into { A: n, B: m } (zero when nothing matches).
async function countBy<T extends string>(keys: readonly T[], count: (key: T) => Promise<number>) {
  const counts = await Promise.all(keys.map(count));
  return Object.fromEntries(keys.map((key, i) => [key, counts[i]])) as Record<T, number>;
}

// One call for the whole dashboard. Every query goes through the tenant helpers, so a user
// only ever counts their own organization (SUPER_ADMIN counts all). A CONTRACTOR only counts
// projects they are assigned to (and the tasks inside them).
export async function getDashboardStats(auth: AuthContext) {
  const visibleProjectIds = await Project.find(visibleProjectFilter(auth)).distinct('_id');
  const taskScope = { projectId: { $in: visibleProjectIds } };
  const isContractor = auth.role === 'CONTRACTOR';

  const [projectsByStatus, tasksByStatus, overdueTasks, pendingApprovals, lowStockItems] = await Promise.all([
    countBy(PROJECT_STATUSES, (status) => Project.countDocuments(visibleProjectFilter(auth, { status }))),
    countBy(TASK_STATUSES, (status) => Task.countDocuments(tenantFilter(auth, { ...taskScope, status }))),
    // Overdue = has a due date in the past and is not finished yet.
    Task.countDocuments(tenantFilter(auth, { ...taskScope, status: { $ne: 'DONE' }, dueDate: { $lt: new Date() } })),
    // Contractors cannot use approvals or inventory, so for them these are simply 0.
    isContractor ? 0 : Approval.countDocuments(tenantFilter(auth, { status: 'PENDING' })),
    // "Low" = quantity is at or below the item's own threshold (items without a threshold never count).
    isContractor
      ? 0
      : InventoryItem.countDocuments(
          tenantFilter(auth, { lowStockThreshold: { $exists: true }, $expr: { $lte: ['$quantity', '$lowStockThreshold'] } }),
        ),
  ]);

  return { projectsByStatus, tasksByStatus, overdueTasks, pendingApprovals, lowStockItems };
}
