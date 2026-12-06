import type { Types } from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app';
import { Approval } from '../src/modules/approval/approval.model';
import { Contractor } from '../src/modules/contractor/contractor.model';
import { Project } from '../src/modules/project/project.model';
import { Task, type TaskStatus } from '../src/modules/task/task.model';
import { bearer, makeOrg, makeUser } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (n: number) => new Date(Date.now() + n * DAY);

async function setup() {
  const orgA = await makeOrg('A');
  const orgB = await makeOrg('B');
  const admin = await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' });
  const pm = await makeUser({ orgId: orgA._id, role: 'PROJECT_MANAGER' });
  const engineer = await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' });
  const contractor = await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' });
  const adminB = await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' });
  const project = await Project.create({
    orgId: orgA._id, name: 'Tower', status: 'ACTIVE', budget: 1000, createdBy: admin._id, members: [contractor._id],
  });
  const other = await Project.create({ orgId: orgA._id, name: 'Mall', status: 'PLANNING', createdBy: admin._id });
  const projectB = await Project.create({ orgId: orgB._id, name: 'Depot', createdBy: adminB._id });
  return { orgA, orgB, admin, pm, engineer, contractor, adminB, project, other, projectB };
}
type Ctx = Awaited<ReturnType<typeof setup>>;
type Actor = Parameters<typeof bearer>[0];

const as = (user: Actor) => ({ Authorization: bearer(user) });
const addExpense = (user: Actor, projectId: string, data: Record<string, unknown> = {}) =>
  request(app).post('/api/expenses').set(as(user)).send({ projectId, category: 'MATERIAL', amount: 100, ...data });

describe('project budget field', () => {
  it('a project can be created and updated with a budget', async () => {
    const ctx = await setup();
    const created = await request(app).post('/api/projects').set(as(ctx.pm)).send({ name: 'New', budget: 250000 });
    expect(created.status).toBe(201);
    expect(created.body.project.budget).toBe(250000);

    const updated = await request(app).patch(`/api/projects/${created.body.project.id}`).set(as(ctx.pm)).send({ budget: 300000 });
    expect(updated.body.project.budget).toBe(300000);
  });

  it('a negative budget is rejected', async () => {
    const ctx = await setup();
    const res = await request(app).post('/api/projects').set(as(ctx.pm)).send({ name: 'New', budget: -5 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('milestones', () => {
  const add = (user: Actor, projectId: string, data: Record<string, unknown> = {}) =>
    request(app).post(`/api/projects/${projectId}/milestones`).set(as(user))
      .send({ title: 'Foundation done', phase: 'Foundation', dueDate: daysFromNow(10).toISOString(), ...data });

  it.each(['admin', 'pm'] as const)('%s can add a milestone, it starts PENDING', async (who) => {
    const ctx = await setup();
    const res = await add(ctx[who], ctx.project.id);
    expect(res.status).toBe(201);
    expect(res.body.project.milestones).toHaveLength(1);
    expect(res.body.project.milestones[0]).toMatchObject({ title: 'Foundation done', phase: 'Foundation', status: 'PENDING' });
  });

  it.each(['engineer', 'contractor'] as const)('%s cannot add a milestone (403)', async (who) => {
    const ctx = await setup();
    expect((await add(ctx[who], ctx.project.id)).status).toBe(403);
  });

  it("another organization's admin gets 404", async () => {
    const ctx = await setup();
    expect((await add(ctx.adminB, ctx.project.id)).status).toBe(404);
  });

  it('a milestone needs a title and a valid date', async () => {
    const ctx = await setup();
    expect((await add(ctx.pm, ctx.project.id, { title: '' })).status).toBe(400);
    expect((await add(ctx.pm, ctx.project.id, { dueDate: 'not-a-date' })).status).toBe(400);
  });

  it('completing a milestone sets status and completedAt', async () => {
    const ctx = await setup();
    const milestoneId = (await add(ctx.pm, ctx.project.id)).body.project.milestones[0].id;
    const res = await request(app).patch(`/api/projects/${ctx.project.id}/milestones/${milestoneId}`)
      .set(as(ctx.pm)).send({ status: 'COMPLETED' });
    expect(res.status).toBe(200);
    expect(res.body.project.milestones[0].status).toBe('COMPLETED');
    expect(res.body.project.milestones[0].completedAt).toBeTruthy();
  });

  it('reopening a milestone clears completedAt', async () => {
    const ctx = await setup();
    const milestoneId = (await add(ctx.pm, ctx.project.id)).body.project.milestones[0].id;
    const url = `/api/projects/${ctx.project.id}/milestones/${milestoneId}`;
    await request(app).patch(url).set(as(ctx.pm)).send({ status: 'COMPLETED' });
    const res = await request(app).patch(url).set(as(ctx.pm)).send({ status: 'PENDING' });
    expect(res.body.project.milestones[0].completedAt).toBeUndefined();
  });

  it('an invalid status is 400 and an unknown milestone is 404', async () => {
    const ctx = await setup();
    const milestoneId = (await add(ctx.pm, ctx.project.id)).body.project.milestones[0].id;
    const bad = await request(app).patch(`/api/projects/${ctx.project.id}/milestones/${milestoneId}`).set(as(ctx.pm)).send({ status: 'NOPE' });
    expect(bad.status).toBe(400);
    const missing = await request(app).patch(`/api/projects/${ctx.project.id}/milestones/000000000000000000000000`).set(as(ctx.pm)).send({ status: 'COMPLETED' });
    expect(missing.status).toBe(404);
  });
});

describe('expenses', () => {
  it.each(['admin', 'pm'] as const)('%s can record an expense; orgId comes from the token', async (who) => {
    const ctx = await setup();
    const res = await addExpense(ctx[who], ctx.project.id, { description: 'Cement', orgId: String(ctx.orgB._id) });
    expect(res.status).toBe(201);
    expect(res.body.expense).toMatchObject({ category: 'MATERIAL', amount: 100, orgId: String(ctx.orgA._id) });
    expect(res.body.expense.createdBy).toBe(ctx[who].id);
  });

  it.each(['engineer', 'contractor'] as const)('%s can neither record nor list expenses (403)', async (who) => {
    const ctx = await setup();
    expect((await addExpense(ctx[who], ctx.project.id)).status).toBe(403);
    expect((await request(app).get('/api/expenses').set(as(ctx[who]))).status).toBe(403);
  });

  it('rejects a zero or negative amount and an unknown category', async () => {
    const ctx = await setup();
    expect((await addExpense(ctx.pm, ctx.project.id, { amount: 0 })).status).toBe(400);
    expect((await addExpense(ctx.pm, ctx.project.id, { amount: -10 })).status).toBe(400);
    expect((await addExpense(ctx.pm, ctx.project.id, { category: 'LUNCH' })).status).toBe(400);
  });

  it("cannot add an expense to another organization's project (404)", async () => {
    const ctx = await setup();
    expect((await addExpense(ctx.pm, ctx.projectB.id)).status).toBe(404);
  });

  it('lists only this organization expenses and can filter by project', async () => {
    const ctx = await setup();
    await addExpense(ctx.pm, ctx.project.id, { amount: 10 });
    await addExpense(ctx.pm, ctx.other.id, { amount: 20 });
    await addExpense(ctx.adminB, ctx.projectB.id, { amount: 30 });

    const all = await request(app).get('/api/expenses').set(as(ctx.pm));
    expect(all.body.items.map((e: { amount: number }) => e.amount).sort()).toEqual([10, 20]);

    const one = await request(app).get(`/api/expenses?projectId=${ctx.project.id}`).set(as(ctx.pm));
    expect(one.body.items).toHaveLength(1);
    expect(one.body.items[0].amount).toBe(10);
  });
});

describe('GET /api/projects/:id/budget', () => {
  const budget = (user: Actor, projectId: string) => request(app).get(`/api/projects/${projectId}/budget`).set(as(user));

  it('adds expenses up and shows utilization, remaining money and a per-category split', async () => {
    const ctx = await setup(); // budget is 1000
    await addExpense(ctx.pm, ctx.project.id, { category: 'MATERIAL', amount: 400 });
    await addExpense(ctx.pm, ctx.project.id, { category: 'CONTRACTOR', amount: 100 });
    const res = await budget(ctx.pm, ctx.project.id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ budget: 1000, spent: 500, remaining: 500, utilization: 50, overBudget: false });
    expect(res.body.byCategory).toMatchObject({ MATERIAL: 400, CONTRACTOR: 100 });
  });

  it('flags a project that spent more than its budget', async () => {
    const ctx = await setup();
    await addExpense(ctx.pm, ctx.project.id, { amount: 600 });
    await addExpense(ctx.pm, ctx.project.id, { amount: 500 });
    const res = await budget(ctx.pm, ctx.project.id);
    expect(res.body).toMatchObject({ spent: 1100, remaining: -100, utilization: 110, overBudget: true });
  });

  it('a project without a budget is never "over budget"', async () => {
    const ctx = await setup();
    await addExpense(ctx.pm, ctx.other.id, { amount: 50 });
    const res = await budget(ctx.pm, ctx.other.id);
    expect(res.body).toMatchObject({ budget: 0, spent: 50, overBudget: false, utilization: 0 });
  });

  it('is 403 for engineers and contractors, and 404 for another organization', async () => {
    const ctx = await setup();
    expect((await budget(ctx.engineer, ctx.project.id)).status).toBe(403);
    expect((await budget(ctx.contractor, ctx.project.id)).status).toBe(403);
    expect((await budget(ctx.adminB, ctx.project.id)).status).toBe(404);
  });
});

describe('dashboard totals', () => {
  const stats = (user: Actor, query = '') => request(app).get(`/api/dashboard/stats${query}`).set(as(user));

  async function fill(ctx: Ctx) {
    await Contractor.create({ orgId: ctx.orgA._id, name: 'C1', trade: 'Electrical', createdBy: ctx.admin._id, projectIds: [ctx.project._id] });
    await Contractor.create({ orgId: ctx.orgA._id, name: 'C2', trade: 'Plumbing', createdBy: ctx.admin._id, projectIds: [ctx.other._id] });
    const t = (projectId: Types.ObjectId, status: TaskStatus) =>
      Task.create({ orgId: ctx.orgA._id, projectId, title: 'T', status, createdBy: ctx.admin._id });
    await t(ctx.project._id, 'DONE');
    await t(ctx.project._id, 'TODO');
    await t(ctx.other._id, 'IN_PROGRESS');
    await t(ctx.other._id, 'DONE');
    await Project.updateOne({ _id: ctx.project._id }, { $set: { milestones: [
      { title: 'late', dueDate: daysFromNow(-5), status: 'PENDING' },
      { title: 'late but done', dueDate: daysFromNow(-5), status: 'COMPLETED' },
      { title: 'future', dueDate: daysFromNow(5), status: 'PENDING' },
    ] } });
    await Approval.create({ orgId: ctx.orgA._id, projectId: ctx.project._id, type: 'MATERIAL', title: 'Bricks', amount: 1, requestedBy: ctx.engineer._id });
    await Approval.create({ orgId: ctx.orgA._id, projectId: ctx.other._id, type: 'EXPENSE', title: 'Crane', amount: 1, requestedBy: ctx.engineer._id });
    await addExpense(ctx.pm, ctx.project.id, { amount: 1200 });
    await addExpense(ctx.pm, ctx.other.id, { amount: 300 });
  }

  it('counts everything the brief asks for for the whole organization', async () => {
    const ctx = await setup();
    await fill(ctx);
    const res = await stats(ctx.admin);
    expect(res.status).toBe(200);
    expect(res.body.totals).toEqual({
      projects: 2, activeProjects: 1, contractors: 2, pendingTasks: 2, delayedMilestones: 1,
      materialRequests: 1, budget: 1000, expenses: 1500, progressPercent: 50,
    });
  });

  it('projectId narrows every number to that project', async () => {
    const ctx = await setup();
    await fill(ctx);
    const res = await stats(ctx.admin, `?projectId=${ctx.project.id}`);
    expect(res.body.totals).toEqual({
      projects: 1, activeProjects: 1, contractors: 1, pendingTasks: 1, delayedMilestones: 1,
      materialRequests: 1, budget: 1000, expenses: 1200, progressPercent: 50,
    });
  });

  it('lists budget utilization per project and highlights the ones over budget', async () => {
    const ctx = await setup();
    await fill(ctx);
    const res = await stats(ctx.admin);
    const tower = res.body.projectBudgets.find((p: { name: string }) => p.name === 'Tower');
    expect(tower).toMatchObject({ budget: 1000, spent: 1200, utilization: 120, overBudget: true });
    const mall = res.body.projectBudgets.find((p: { name: string }) => p.name === 'Mall');
    expect(mall.overBudget).toBe(false);
  });

  it('a project that does not exist for this user is 404', async () => {
    const ctx = await setup();
    expect((await stats(ctx.admin, `?projectId=${ctx.projectB.id}`)).status).toBe(404);
    expect((await stats(ctx.admin, '?projectId=nope')).status).toBe(400);
  });

  it('a contractor never sees money; only the projects they are assigned to count', async () => {
    const ctx = await setup();
    await fill(ctx);
    const res = await stats(ctx.contractor);
    expect(res.body.totals).toMatchObject({ projects: 1, budget: 0, expenses: 0, materialRequests: 0 });
    expect(res.body.projectBudgets).toEqual([]);
    expect((await stats(ctx.contractor, `?projectId=${ctx.other.id}`)).status).toBe(404);
  });

  it("another organization's numbers are never mixed in", async () => {
    const ctx = await setup();
    await fill(ctx);
    const res = await stats(ctx.adminB);
    expect(res.body.totals).toMatchObject({ projects: 1, budget: 0, expenses: 0, contractors: 0 });
  });
});
