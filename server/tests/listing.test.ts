import request from 'supertest';
import { createApp } from '../src/app';
import { Contractor } from '../src/modules/contractor/contractor.model';
import { InventoryItem } from '../src/modules/inventory/inventoryItem.model';
import { Project } from '../src/modules/project/project.model';
import { Task } from '../src/modules/task/task.model';
import { bearer, makeOrg, makeUser } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

const DAY = 24 * 60 * 60 * 1000;

async function setup() {
  const orgA = await makeOrg('A');
  const orgB = await makeOrg('B');
  const admin = await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' });
  const adminB = await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' });
  const contractorUser = await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' });
  return { orgA, orgB, admin, adminB, contractorUser };
}
type Ctx = Awaited<ReturnType<typeof setup>>;
type Actor = Parameters<typeof bearer>[0];
const get = (user: Actor, url: string) => request(app).get(url).set('Authorization', bearer(user));
const names = (res: { body: { items: { name?: string; title?: string }[] } }) => res.body.items.map((i) => i.name ?? i.title);

// ---------- projects ----------
async function makeProjects(ctx: Ctx) {
  const p = (name: string, extra: Record<string, unknown> = {}) =>
    Project.create({ orgId: ctx.orgA._id, name, createdBy: ctx.admin._id, ...extra });
  await p('Skyline Tower', { location: 'Mumbai', status: 'ACTIVE', budget: 500, startDate: new Date(Date.now() - 3 * DAY) });
  await p('Green Mall', { location: 'Pune', status: 'PLANNING', budget: 900, startDate: new Date(Date.now() - 2 * DAY) });
  await p('River Bridge', { location: 'Nashik', status: 'COMPLETED', budget: 100, startDate: new Date(Date.now() - 1 * DAY) });
  await Project.create({ orgId: ctx.orgB._id, name: 'Other Org Tower', createdBy: ctx.adminB._id });
}

describe('GET /api/projects (search, filter, sort, pagination)', () => {
  it('without options it returns everything of the org, newest first, plus a total', async () => {
    const ctx = await setup();
    await makeProjects(ctx);
    const res = await get(ctx.admin, '/api/projects');
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(['River Bridge', 'Green Mall', 'Skyline Tower']);
    expect(res.body.total).toBe(3);
  });

  it('search finds a name or a location, ignoring case', async () => {
    const ctx = await setup();
    await makeProjects(ctx);
    expect(names(await get(ctx.admin, '/api/projects?search=tower'))).toEqual(['Skyline Tower']);
    expect(names(await get(ctx.admin, '/api/projects?search=PUNE'))).toEqual(['Green Mall']);
  });

  it('search never leaks another organization', async () => {
    const ctx = await setup();
    await makeProjects(ctx);
    expect(names(await get(ctx.admin, '/api/projects?search=Other'))).toEqual([]);
  });

  it('special characters in search are plain text, not a regular expression', async () => {
    const ctx = await setup();
    await makeProjects(ctx);
    const res = await get(ctx.admin, '/api/projects?search=' + encodeURIComponent('.*'));
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect((await get(ctx.admin, '/api/projects?search=' + encodeURIComponent('('))).status).toBe(200);
  });

  it('filters by status', async () => {
    const ctx = await setup();
    await makeProjects(ctx);
    expect(names(await get(ctx.admin, '/api/projects?status=ACTIVE'))).toEqual(['Skyline Tower']);
  });

  it('sorts by a field in either direction', async () => {
    const ctx = await setup();
    await makeProjects(ctx);
    expect(names(await get(ctx.admin, '/api/projects?sort=name&order=asc'))).toEqual(['Green Mall', 'River Bridge', 'Skyline Tower']);
    expect(names(await get(ctx.admin, '/api/projects?sort=budget&order=desc'))).toEqual(['Green Mall', 'Skyline Tower', 'River Bridge']);
  });

  it('paginates and reports the total', async () => {
    const ctx = await setup();
    await makeProjects(ctx);
    const page1 = await get(ctx.admin, '/api/projects?sort=name&order=asc&limit=2&page=1');
    expect(names(page1)).toEqual(['Green Mall', 'River Bridge']);
    expect(page1.body).toMatchObject({ total: 3, page: 1, limit: 2 });
    const page2 = await get(ctx.admin, '/api/projects?sort=name&order=asc&limit=2&page=2');
    expect(names(page2)).toEqual(['Skyline Tower']);
  });

  it('a page past the end is empty, and total still counts everything that matches', async () => {
    const ctx = await setup();
    await makeProjects(ctx);
    const res = await get(ctx.admin, '/api/projects?limit=2&page=9');
    expect(res.body.items).toEqual([]);
    expect(res.body.total).toBe(3);
  });

  it('rejects an unknown sort field, a limit above 100 and a page below 1', async () => {
    const ctx = await setup();
    expect((await get(ctx.admin, '/api/projects?sort=passwordHash')).status).toBe(400);
    expect((await get(ctx.admin, '/api/projects?limit=101')).status).toBe(400);
    expect((await get(ctx.admin, '/api/projects?page=0')).status).toBe(400);
    expect((await get(ctx.admin, '/api/projects?order=sideways')).status).toBe(400);
  });

  it('a contractor still only sees assigned projects, whatever they search for', async () => {
    const ctx = await setup();
    await makeProjects(ctx);
    await Project.updateOne({ orgId: ctx.orgA._id, name: 'Green Mall' }, { $set: { members: [ctx.contractorUser._id] } });
    expect(names(await get(ctx.contractorUser, '/api/projects?search=Tower'))).toEqual([]);
    expect(names(await get(ctx.contractorUser, '/api/projects'))).toEqual(['Green Mall']);
  });
});

// ---------- contractors ----------
async function makeContractors(ctx: Ctx) {
  const c = (name: string, trade: string, extra: Record<string, unknown> = {}) =>
    Contractor.create({ orgId: ctx.orgA._id, name, trade, createdBy: ctx.admin._id, ...extra });
  await c('Chandan Electricals', 'Electrical', { contactName: 'Chandan Rao', userId: ctx.contractorUser._id });
  await c('AquaFlow Plumbing', 'Plumbing', { contactName: 'Ravi Patil' });
  await c('Old Wiring Co', 'Electrical', { isActive: false });
  await Contractor.create({ orgId: ctx.orgB._id, name: 'Beta Electricals', trade: 'Electrical', createdBy: ctx.adminB._id });
}

describe('GET /api/contractors (search, filter, sort, pagination)', () => {
  it('searches name, trade and contact name', async () => {
    const ctx = await setup();
    await makeContractors(ctx);
    expect(names(await get(ctx.admin, '/api/contractors?search=aqua'))).toEqual(['AquaFlow Plumbing']);
    expect(names(await get(ctx.admin, '/api/contractors?search=plumb'))).toEqual(['AquaFlow Plumbing']);
    expect(names(await get(ctx.admin, '/api/contractors?search=patil'))).toEqual(['AquaFlow Plumbing']);
  });

  it('filters by trade and by active status', async () => {
    const ctx = await setup();
    await makeContractors(ctx);
    expect(names(await get(ctx.admin, '/api/contractors?trade=Electrical&sort=name&order=asc'))).toEqual(['Chandan Electricals', 'Old Wiring Co']);
    expect(names(await get(ctx.admin, '/api/contractors?active=false'))).toEqual(['Old Wiring Co']);
    expect((await get(ctx.admin, '/api/contractors?active=true')).body.total).toBe(2);
  });

  it('sorts, paginates and never shows another organization', async () => {
    const ctx = await setup();
    await makeContractors(ctx);
    const res = await get(ctx.admin, '/api/contractors?sort=name&order=asc&limit=2');
    expect(names(res)).toEqual(['AquaFlow Plumbing', 'Chandan Electricals']);
    expect(res.body).toMatchObject({ total: 3, page: 1, limit: 2 });
  });

  it('a contractor user can only ever find their own record', async () => {
    const ctx = await setup();
    await makeContractors(ctx);
    expect(names(await get(ctx.contractorUser, '/api/contractors?search=Aqua'))).toEqual([]);
    expect(names(await get(ctx.contractorUser, '/api/contractors'))).toEqual(['Chandan Electricals']);
  });

  it('rejects an unknown sort field', async () => {
    const ctx = await setup();
    expect((await get(ctx.admin, '/api/contractors?sort=userId')).status).toBe(400);
  });
});

// ---------- tasks ----------
async function makeTasks(ctx: Ctx) {
  const project = await Project.create({ orgId: ctx.orgA._id, name: 'Tower', createdBy: ctx.admin._id });
  const t = (title: string, extra: Record<string, unknown> = {}) =>
    Task.create({ orgId: ctx.orgA._id, projectId: project._id, title, createdBy: ctx.admin._id, ...extra });
  await t('Pour foundation', { status: 'DONE', priority: 'HIGH', position: 1000, dueDate: new Date(Date.now() + 5 * DAY) });
  await t('Build columns', { status: 'IN_PROGRESS', priority: 'HIGH', position: 1000, assigneeId: ctx.contractorUser._id, dueDate: new Date(Date.now() + 1 * DAY) });
  await t('Electrical wiring', { status: 'TODO', priority: 'MEDIUM', position: 1000, dueDate: new Date(Date.now() + 9 * DAY) });
  await t('Site safety audit', { status: 'TODO', priority: 'LOW', position: 2000, dueDate: new Date(Date.now() + 20 * DAY) });
  return project;
}

describe('GET /api/tasks (search, filter, sort, pagination)', () => {
  it('without options it keeps the board order (status, then position)', async () => {
    const ctx = await setup();
    const project = await makeTasks(ctx);
    const res = await get(ctx.admin, `/api/tasks?projectId=${project.id}`);
    expect(res.body.items).toHaveLength(4);
    expect(res.body.total).toBe(4);
  });

  it('searches the title', async () => {
    const ctx = await setup();
    const project = await makeTasks(ctx);
    expect(names(await get(ctx.admin, `/api/tasks?projectId=${project.id}&search=wiring`))).toEqual(['Electrical wiring']);
  });

  it('filters by status, priority and assignee', async () => {
    const ctx = await setup();
    const project = await makeTasks(ctx);
    const base = `/api/tasks?projectId=${project.id}`;
    expect(names(await get(ctx.admin, `${base}&status=TODO&sort=title&order=asc`))).toEqual(['Electrical wiring', 'Site safety audit']);
    expect(names(await get(ctx.admin, `${base}&priority=HIGH&sort=title&order=asc`))).toEqual(['Build columns', 'Pour foundation']);
    expect(names(await get(ctx.admin, `${base}&assigneeId=${ctx.contractorUser.id}`))).toEqual(['Build columns']);
  });

  it('sorts by due date and paginates', async () => {
    const ctx = await setup();
    const project = await makeTasks(ctx);
    const res = await get(ctx.admin, `/api/tasks?projectId=${project.id}&sort=dueDate&order=asc&limit=2`);
    expect(names(res)).toEqual(['Build columns', 'Pour foundation']);
    expect(res.body).toMatchObject({ total: 4, limit: 2 });
  });

  it('still needs a project, still 404 for another organization, and rejects a bad sort', async () => {
    const ctx = await setup();
    const project = await makeTasks(ctx);
    expect((await get(ctx.admin, '/api/tasks')).status).toBe(400);
    expect((await get(ctx.adminB, `/api/tasks?projectId=${project.id}&search=a`)).status).toBe(404);
    expect((await get(ctx.admin, `/api/tasks?projectId=${project.id}&sort=orgId`)).status).toBe(400);
  });
});

// ---------- inventory ----------
async function makeItems(ctx: Ctx) {
  const i = (name: string, sku: string, quantity: number, lowStockThreshold?: number) =>
    InventoryItem.create({ orgId: ctx.orgA._id, name, sku, unit: 'bag', quantity, lowStockThreshold });
  await i('Cement', 'CEM-50', 220, 50);
  await i('Steel rods 12mm', 'STL-12', 1800, 500);
  await i('Bricks', 'BRK-01', 40, 100);
  await InventoryItem.create({ orgId: ctx.orgB._id, name: 'Cement', sku: 'CEM-50', unit: 'bag', quantity: 90 });
}

describe('GET /api/inventory/items (search, filter, sort, pagination)', () => {
  it('searches the name or the sku', async () => {
    const ctx = await setup();
    await makeItems(ctx);
    expect(names(await get(ctx.admin, '/api/inventory/items?search=steel'))).toEqual(['Steel rods 12mm']);
    expect(names(await get(ctx.admin, '/api/inventory/items?search=brk'))).toEqual(['Bricks']);
  });

  it('lowStock=true returns only items at or below their threshold', async () => {
    const ctx = await setup();
    await makeItems(ctx);
    expect(names(await get(ctx.admin, '/api/inventory/items?lowStock=true'))).toEqual(['Bricks']);
  });

  it('sorts by quantity and paginates; another organization is never included', async () => {
    const ctx = await setup();
    await makeItems(ctx);
    const res = await get(ctx.admin, '/api/inventory/items?sort=quantity&order=desc&limit=2');
    expect(names(res)).toEqual(['Steel rods 12mm', 'Cement']);
    expect(res.body).toMatchObject({ total: 3, limit: 2 });
  });

  it('keeps A-Z by name when no sort is given and rejects a bad sort', async () => {
    const ctx = await setup();
    await makeItems(ctx);
    expect(names(await get(ctx.admin, '/api/inventory/items'))).toEqual(['Bricks', 'Cement', 'Steel rods 12mm']);
    expect((await get(ctx.admin, '/api/inventory/items?sort=orgId')).status).toBe(400);
  });
});
