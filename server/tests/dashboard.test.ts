import request from 'supertest';
import { createApp } from '../src/app';
import { Approval } from '../src/modules/approval/approval.model';
import { InventoryItem } from '../src/modules/inventory/inventoryItem.model';
import { Project } from '../src/modules/project/project.model';
import { Task, TASK_STATUSES } from '../src/modules/task/task.model';
import { bearer, makeOrg, makeUser } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

const day = 24 * 60 * 60 * 1000;

async function setup() {
  const orgA = await makeOrg('A');
  const orgB = await makeOrg('B');
  const admin = await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' });
  const adminB = await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' });
  const contractor = await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' });

  const mine = await Project.create({ orgId: orgA._id, name: 'Assigned', status: 'ACTIVE', createdBy: admin._id, members: [contractor._id] });
  const other = await Project.create({ orgId: orgA._id, name: 'Not assigned', status: 'PLANNING', createdBy: admin._id });
  const foreign = await Project.create({ orgId: orgB._id, name: 'Other org', status: 'ACTIVE', createdBy: adminB._id });

  const task = (project: typeof mine, status: (typeof TASK_STATUSES)[number], extra = {}) =>
    Task.create({ orgId: project.orgId, projectId: project._id, title: 't', status, createdBy: admin._id, ...extra });
  await task(mine, 'TODO');
  await task(mine, 'DONE');
  await task(mine, 'IN_PROGRESS', { dueDate: new Date(Date.now() - 2 * day) }); // overdue
  await task(mine, 'DONE', { dueDate: new Date(Date.now() - 2 * day) }); // late but finished: not overdue
  await task(other, 'TODO');
  await task(foreign, 'BLOCKED');

  await InventoryItem.create([
    { orgId: orgA._id, name: 'Cement', unit: 'bag', quantity: 5, lowStockThreshold: 10 }, // low
    { orgId: orgA._id, name: 'Steel', unit: 'kg', quantity: 500, lowStockThreshold: 10 },
    { orgId: orgA._id, name: 'Sand', unit: 'kg', quantity: 1 }, // no threshold: never "low"
    { orgId: orgB._id, name: 'Cement B', unit: 'bag', quantity: 0, lowStockThreshold: 10 },
  ]);
  await Approval.create([
    { orgId: orgA._id, projectId: mine._id, type: 'MATERIAL', title: 'a', requestedBy: admin._id },
    { orgId: orgA._id, projectId: mine._id, type: 'MATERIAL', title: 'b', requestedBy: admin._id, status: 'APPROVED' },
    { orgId: orgB._id, projectId: foreign._id, type: 'MATERIAL', title: 'c', requestedBy: adminB._id },
  ]);
  return { admin, adminB, contractor, superAdmin: await makeUser({ role: 'SUPER_ADMIN' }) };
}

const get = (as: Parameters<typeof bearer>[0]) => request(app).get('/api/dashboard/stats').set('Authorization', bearer(as));

describe('GET /api/dashboard/stats', () => {
  it('counts only the caller org: projects, tasks, overdue, approvals, low stock', async () => {
    const { admin } = await setup();
    const res = await get(admin);
    expect(res.status).toBe(200);
    expect(res.body.projectsByStatus).toEqual({ PLANNING: 1, ACTIVE: 1, ON_HOLD: 0, COMPLETED: 0 });
    expect(res.body.tasksByStatus).toEqual({ TODO: 2, IN_PROGRESS: 1, BLOCKED: 0, DONE: 2 });
    expect(res.body.overdueTasks).toBe(1);
    expect(res.body.pendingApprovals).toBe(1);
    expect(res.body.lowStockItems).toBe(1);
  });

  it('another org sees its own numbers, never A', async () => {
    const { adminB } = await setup();
    const res = await get(adminB);
    expect(res.body.projectsByStatus.ACTIVE).toBe(1);
    expect(res.body.tasksByStatus).toEqual({ TODO: 0, IN_PROGRESS: 0, BLOCKED: 1, DONE: 0 });
    expect(res.body.pendingApprovals).toBe(1);
    expect(res.body.lowStockItems).toBe(1);
  });

  it('a CONTRACTOR only counts projects and tasks of projects they are assigned to', async () => {
    const { contractor } = await setup();
    const res = await get(contractor);
    expect(res.body.projectsByStatus).toEqual({ PLANNING: 0, ACTIVE: 1, ON_HOLD: 0, COMPLETED: 0 });
    expect(res.body.tasksByStatus).toEqual({ TODO: 1, IN_PROGRESS: 1, BLOCKED: 0, DONE: 2 });
    // contractors have no access to approvals or inventory, so they see zero
    expect(res.body.pendingApprovals).toBe(0);
    expect(res.body.lowStockItems).toBe(0);
  });

  it('SUPER_ADMIN counts every org', async () => {
    const { superAdmin } = await setup();
    const res = await get(superAdmin);
    expect(res.body.projectsByStatus).toEqual({ PLANNING: 1, ACTIVE: 2, ON_HOLD: 0, COMPLETED: 0 });
    expect(res.body.pendingApprovals).toBe(2);
    expect(res.body.lowStockItems).toBe(2);
  });

  it('401 without a token', async () => {
    expect((await request(app).get('/api/dashboard/stats')).status).toBe(401);
  });
});
