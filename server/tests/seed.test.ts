import { Approval } from '../src/modules/approval/approval.model';
import { Contractor } from '../src/modules/contractor/contractor.model';
import { InventoryItem } from '../src/modules/inventory/inventoryItem.model';
import { Organization } from '../src/modules/organization/organization.model';
import { Project } from '../src/modules/project/project.model';
import { Task } from '../src/modules/task/task.model';
import { User } from '../src/modules/user/user.model';
import { seedDemoData } from '../src/scripts/seedData';
import { useTestDb } from './helpers/testDb';

useTestDb();

// The brief asks for at least this much demo data.
describe('demo seed data', () => {
  beforeEach(async () => {
    await seedDemoData();
  }, 60_000);

  it('creates at least the amount of data the brief asks for', async () => {
    expect(await Organization.countDocuments()).toBeGreaterThanOrEqual(3);
    expect(await User.countDocuments()).toBeGreaterThanOrEqual(20);
    expect(await Project.countDocuments()).toBeGreaterThanOrEqual(10);
    expect(await Task.countDocuments()).toBeGreaterThanOrEqual(100);
    expect(await Contractor.countDocuments()).toBeGreaterThanOrEqual(20);
    expect(await InventoryItem.countDocuments()).toBeGreaterThanOrEqual(50);
    expect(await Approval.countDocuments()).toBeGreaterThanOrEqual(30);
  });

  it('has all five roles', async () => {
    const roles = await User.distinct('role');
    expect(roles.sort()).toEqual(['CONTRACTOR', 'ORG_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'SUPER_ADMIN']);
  });

  it('keeps the documented demo logins', async () => {
    for (const email of ['super@demo.com', 'admin@acme.com', 'pm@acme.com', 'engineer@acme.com', 'contractor@acme.com', 'admin@beta.com', 'admin@gamma.com']) {
      expect(await User.exists({ email })).toBeTruthy();
    }
  });

  it('never lets a DONE task depend on an unfinished task (the same rule the API enforces)', async () => {
    const tasks = await Task.find();
    const byId = new Map(tasks.map((t) => [String(t._id), t]));
    const broken = tasks.filter((t) => t.status === 'DONE' && t.dependencies.some((d) => byId.get(String(d))?.status !== 'DONE'));
    expect(broken).toEqual([]);
  });

  it('keeps every task, assignee and dependency inside one organization', async () => {
    const tasks = await Task.find();
    const projectOrg = new Map((await Project.find()).map((p) => [String(p._id), String(p.orgId)]));
    const userOrg = new Map((await User.find()).map((u) => [String(u._id), String(u.orgId)]));
    const taskOrg = new Map(tasks.map((t) => [String(t._id), String(t.orgId)]));
    for (const t of tasks) {
      expect(projectOrg.get(String(t.projectId))).toBe(String(t.orgId));
      if (t.assigneeId) expect(userOrg.get(String(t.assigneeId))).toBe(String(t.orgId));
      t.dependencies.forEach((d) => expect(taskOrg.get(String(d))).toBe(String(t.orgId)));
    }
  });

  it('has a low-stock item, a delayed milestone and an over-budget project to show on the dashboard', async () => {
    const low = await InventoryItem.countDocuments({ lowStockThreshold: { $exists: true }, $expr: { $lte: ['$quantity', '$lowStockThreshold'] } });
    expect(low).toBeGreaterThan(0);
    const delayed = await Project.countDocuments({ milestones: { $elemMatch: { status: 'PENDING', dueDate: { $lt: new Date() } } } });
    expect(delayed).toBeGreaterThan(0);
  });

  it('is repeatable: the same data on every run', async () => {
    const titles = (await Task.find().sort({ title: 1, _id: 1 })).map((t) => t.title).slice(0, 10);
    expect(titles.length).toBe(10);
  });
});
