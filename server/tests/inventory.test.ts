import request from 'supertest';
import { createApp } from '../src/app';
import { AuditLog } from '../src/modules/audit/auditLog.model';
import { Allocation } from '../src/modules/inventory/allocation.model';
import { InventoryItem } from '../src/modules/inventory/inventoryItem.model';
import { Project } from '../src/modules/project/project.model';
import { bearer, makeOrg, makeUser } from './helpers/factories';
import { useTestDb } from './helpers/testDb';

const app = createApp({ clientOrigin: 'http://localhost:3000' });
useTestDb();

async function setup() {
  const orgA = await makeOrg('A');
  const orgB = await makeOrg('B');
  const admin = await makeUser({ orgId: orgA._id, role: 'ORG_ADMIN' });
  const pm = await makeUser({ orgId: orgA._id, role: 'PROJECT_MANAGER' });
  const engineer = await makeUser({ orgId: orgA._id, role: 'SITE_ENGINEER' });
  const contractor = await makeUser({ orgId: orgA._id, role: 'CONTRACTOR' });
  const adminB = await makeUser({ orgId: orgB._id, role: 'ORG_ADMIN' });
  const superAdmin = await makeUser({ role: 'SUPER_ADMIN' });
  const project = await Project.create({ orgId: orgA._id, name: 'Tower', createdBy: admin._id });
  const projectB = await Project.create({ orgId: orgB._id, name: 'Other', createdBy: adminB._id });
  const cement = await InventoryItem.create({ orgId: orgA._id, name: 'Cement', unit: 'bag', quantity: 10 });
  const cementB = await InventoryItem.create({ orgId: orgB._id, name: 'Steel', unit: 'kg', quantity: 50 });
  return { orgA, orgB, admin, pm, engineer, contractor, adminB, superAdmin, project, projectB, cement, cementB };
}
type Ctx = Awaited<ReturnType<typeof setup>>;
type Who = Parameters<typeof bearer>[0];

const createItem = (as: Who, data: object) => request(app).post('/api/inventory/items').set('Authorization', bearer(as)).send(data);
const allocate = (as: Who, data: object) => request(app).post('/api/inventory/allocations').set('Authorization', bearer(as)).send(data);
const restock = (as: Who, id: string, quantity: unknown) =>
  request(app).post(`/api/inventory/items/${id}/restock`).set('Authorization', bearer(as)).send({ quantity });
const stockOf = async (id: string) => (await InventoryItem.findById(id))!.quantity;

describe('POST /api/inventory/items', () => {
  it.each(['admin', 'pm'] as const)('%s creates an item in their own org', async (who) => {
    const ctx = await setup();
    const res = await createItem(ctx[who], { name: 'Sand', unit: 'ton', quantity: 5, lowStockThreshold: 2 });
    expect(res.status).toBe(201);
    expect(res.body.item).toMatchObject({ name: 'Sand', unit: 'ton', quantity: 5, lowStockThreshold: 2, orgId: String(ctx.orgA._id) });
  });

  it('starts with zero stock when no quantity is given', async () => {
    const ctx = await setup();
    const res = await createItem(ctx.admin, { name: 'Bricks', unit: 'pcs' });
    expect(res.body.item.quantity).toBe(0);
  });

  it('ignores an orgId sent in the body: orgId comes from the token', async () => {
    const ctx = await setup();
    const res = await createItem(ctx.admin, { name: 'Sand', unit: 'ton', orgId: String(ctx.orgB._id) });
    expect(res.body.item.orgId).toBe(String(ctx.orgA._id));
  });

  it.each(['engineer', 'contractor', 'superAdmin'] as const)('403 for %s', async (who) => {
    const ctx = await setup();
    expect((await createItem(ctx[who], { name: 'Sand', unit: 'ton' })).status).toBe(403);
  });

  it.each([
    ['empty name', { name: ' ', unit: 'bag' }],
    ['missing unit', { name: 'Sand' }],
    ['negative stock', { name: 'Sand', unit: 'bag', quantity: -1 }],
    ['negative threshold', { name: 'Sand', unit: 'bag', lowStockThreshold: -3 }],
  ])('400 for %s', async (_label, body) => {
    const ctx = await setup();
    expect((await createItem(ctx.admin, body)).status).toBe(400);
  });

  it('409 for a duplicate sku in the same org, but the same sku is fine in another org', async () => {
    const ctx = await setup();
    expect((await createItem(ctx.admin, { name: 'A', unit: 'bag', sku: 'CEM-1' })).status).toBe(201);
    expect((await createItem(ctx.admin, { name: 'B', unit: 'bag', sku: 'CEM-1' })).status).toBe(409);
    expect((await createItem(ctx.adminB, { name: 'C', unit: 'bag', sku: 'CEM-1' })).status).toBe(201);
  });

  it('writes an INVENTORY_ITEM_CREATED audit entry', async () => {
    const ctx = await setup();
    const res = await createItem(ctx.admin, { name: 'Sand', unit: 'ton' });
    const log = await AuditLog.findOne({ action: 'INVENTORY_ITEM_CREATED', resourceId: res.body.item.id });
    expect(String(log!.actorId)).toBe(ctx.admin.id);
    expect(String(log!.orgId)).toBe(String(ctx.orgA._id));
  });
});

describe('GET /api/inventory/items', () => {
  it.each(['admin', 'pm', 'engineer'] as const)('%s sees only items of their org', async (who) => {
    const ctx = await setup();
    const res = await request(app).get('/api/inventory/items').set('Authorization', bearer(ctx[who]));
    expect(res.status).toBe(200);
    expect(res.body.items.map((i: { name: string }) => i.name)).toEqual(['Cement']);
  });

  it('SUPER_ADMIN sees every org (read only)', async () => {
    const ctx = await setup();
    const res = await request(app).get('/api/inventory/items').set('Authorization', bearer(ctx.superAdmin));
    expect(res.body.items).toHaveLength(2);
  });

  it('403 for a contractor, 401 without a token', async () => {
    const ctx = await setup();
    expect((await request(app).get('/api/inventory/items').set('Authorization', bearer(ctx.contractor))).status).toBe(403);
    expect((await request(app).get('/api/inventory/items')).status).toBe(401);
  });
});

describe('PATCH /api/inventory/items/:id', () => {
  const patch = (as: Who, id: string, body: object) => request(app).patch(`/api/inventory/items/${id}`).set('Authorization', bearer(as)).send(body);

  it('updates name, sku, unit and threshold', async () => {
    const ctx = await setup();
    const res = await patch(ctx.pm, ctx.cement.id, { name: 'OPC Cement', sku: 'C-1', unit: 'sack', lowStockThreshold: 4 });
    expect(res.status).toBe(200);
    expect(res.body.item).toMatchObject({ name: 'OPC Cement', sku: 'C-1', unit: 'sack', lowStockThreshold: 4 });
    expect(await AuditLog.countDocuments({ action: 'INVENTORY_ITEM_UPDATED', resourceId: ctx.cement._id })).toBe(1);
  });

  it('cannot change the stock or orgId directly', async () => {
    const ctx = await setup();
    await patch(ctx.admin, ctx.cement.id, { name: 'X', quantity: 9999, orgId: String(ctx.orgB._id) });
    const saved = await InventoryItem.findById(ctx.cement.id);
    expect(saved!.quantity).toBe(10);
    expect(String(saved!.orgId)).toBe(String(ctx.orgA._id));
  });

  it('404 for an item of another org, and it stays unchanged', async () => {
    const ctx = await setup();
    const res = await patch(ctx.admin, ctx.cementB.id, { name: 'Hacked' });
    expect(res.status).toBe(404);
    expect((await InventoryItem.findById(ctx.cementB.id))!.name).toBe('Steel');
  });

  it('403 for an engineer', async () => {
    const ctx = await setup();
    expect((await patch(ctx.engineer, ctx.cement.id, { name: 'X' })).status).toBe(403);
  });
});

describe('POST /api/inventory/items/:id/restock', () => {
  it('adds to the stock and audits it', async () => {
    const ctx = await setup();
    const res = await restock(ctx.pm, ctx.cement.id, 15);
    expect(res.status).toBe(200);
    expect(res.body.item.quantity).toBe(25);
    expect(await stockOf(ctx.cement.id)).toBe(25);
    expect(await AuditLog.countDocuments({ action: 'INVENTORY_RESTOCKED', resourceId: ctx.cement._id })).toBe(1);
  });

  it('concurrent restocks do not lose updates (atomic $inc)', async () => {
    const ctx = await setup();
    await Promise.all(Array.from({ length: 10 }, () => restock(ctx.admin, ctx.cement.id, 2)));
    expect(await stockOf(ctx.cement.id)).toBe(30);
  });

  it.each([0, -5, 'ten'])('400 for quantity %p', async (q) => {
    const ctx = await setup();
    expect((await restock(ctx.admin, ctx.cement.id, q)).status).toBe(400);
    expect(await stockOf(ctx.cement.id)).toBe(10);
  });

  it('404 for another org item, 403 for an engineer', async () => {
    const ctx = await setup();
    expect((await restock(ctx.admin, ctx.cementB.id, 5)).status).toBe(404);
    expect(await stockOf(ctx.cementB.id)).toBe(50);
    expect((await restock(ctx.engineer, ctx.cement.id, 5)).status).toBe(403);
  });

  it('404 for a malformed id', async () => {
    const ctx = await setup();
    expect((await restock(ctx.admin, 'nope', 5)).status).toBe(404);
  });
});

describe('POST /api/inventory/allocations', () => {
  const body = (ctx: Ctx, quantity: unknown, over = {}) => ({ itemId: ctx.cement.id, projectId: ctx.project.id, quantity, ...over });

  it.each(['admin', 'pm', 'engineer'] as const)('%s allocates stock to a project', async (who) => {
    const ctx = await setup();
    const res = await allocate(ctx[who], body(ctx, 4));
    expect(res.status).toBe(201);
    expect(res.body.allocation).toMatchObject({ quantity: 4, itemId: ctx.cement.id, projectId: ctx.project.id, allocatedBy: ctx[who].id });
    expect(res.body.item.quantity).toBe(6);
    expect(await stockOf(ctx.cement.id)).toBe(6);
    expect(await Allocation.countDocuments()).toBe(1);
  });

  it('allocating exactly all the stock is allowed and leaves 0', async () => {
    const ctx = await setup();
    expect((await allocate(ctx.admin, body(ctx, 10))).status).toBe(201);
    expect(await stockOf(ctx.cement.id)).toBe(0);
  });

  it('409 INSUFFICIENT_STOCK when asking for more than is left; nothing changes', async () => {
    const ctx = await setup();
    const res = await allocate(ctx.admin, body(ctx, 11));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(await stockOf(ctx.cement.id)).toBe(10);
    expect(await Allocation.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments({ action: 'INVENTORY_ALLOCATED' })).toBe(0);
  });

  it('writes an INVENTORY_ALLOCATED audit entry', async () => {
    const ctx = await setup();
    const res = await allocate(ctx.engineer, body(ctx, 2));
    const log = await AuditLog.findOne({ action: 'INVENTORY_ALLOCATED', resourceId: res.body.allocation.id });
    expect(String(log!.actorId)).toBe(ctx.engineer.id);
    expect(String(log!.orgId)).toBe(String(ctx.orgA._id));
  });

  it('ignores an orgId in the body: the allocation belongs to the caller org', async () => {
    const ctx = await setup();
    const res = await allocate(ctx.admin, body(ctx, 1, { orgId: String(ctx.orgB._id) }));
    expect(res.status).toBe(201);
    expect(String((await Allocation.findOne())!.orgId)).toBe(String(ctx.orgA._id));
  });

  it('404 for an item of another org (stock untouched)', async () => {
    const ctx = await setup();
    const res = await allocate(ctx.admin, body(ctx, 1, { itemId: ctx.cementB.id }));
    expect(res.status).toBe(404);
    expect(await stockOf(ctx.cementB.id)).toBe(50);
  });

  it('404 for a project of another org (stock untouched)', async () => {
    const ctx = await setup();
    const res = await allocate(ctx.admin, body(ctx, 1, { projectId: ctx.projectB.id }));
    expect(res.status).toBe(404);
    expect(await stockOf(ctx.cement.id)).toBe(10);
  });

  it('404 for an item that does not exist', async () => {
    const ctx = await setup();
    const res = await allocate(ctx.admin, body(ctx, 1, { itemId: ctx.project.id }));
    expect(res.status).toBe(404);
  });

  it.each(['contractor', 'superAdmin'] as const)('403 for %s', async (who) => {
    const ctx = await setup();
    expect((await allocate(ctx[who], body(ctx, 1))).status).toBe(403);
    expect(await stockOf(ctx.cement.id)).toBe(10);
  });

  it.each([0, -2, 'two', null])('400 for quantity %p', async (q) => {
    const ctx = await setup();
    expect((await allocate(ctx.admin, body(ctx, q))).status).toBe(400);
    expect(await stockOf(ctx.cement.id)).toBe(10);
  });

  it('400 for malformed ids', async () => {
    const ctx = await setup();
    expect((await allocate(ctx.admin, body(ctx, 1, { itemId: 'x' }))).status).toBe(400);
    expect((await allocate(ctx.admin, body(ctx, 1, { projectId: 'y' }))).status).toBe(400);
  });
});

describe('allocation under concurrency: stock never goes negative', () => {
  it('stock 10, five requests of 3 at the same time: exactly 3 succeed, stock ends at 1', async () => {
    const ctx = await setup();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => allocate(ctx.admin, { itemId: ctx.cement.id, projectId: ctx.project.id, quantity: 3 })),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 201, 201, 409, 409]);
    results.filter((r) => r.status === 409).forEach((r) => expect(r.body.error.code).toBe('INSUFFICIENT_STOCK'));

    expect(await stockOf(ctx.cement.id)).toBe(1);
    const allocations = await Allocation.find();
    expect(allocations).toHaveLength(3); // one record per success, none for the failures
    expect(allocations.reduce((sum, a) => sum + a.quantity, 0)).toBe(9);
    expect(await AuditLog.countDocuments({ action: 'INVENTORY_ALLOCATED' })).toBe(3);
  });

  it('stock 5, twelve requests of 1: exactly 5 succeed and stock ends at 0, never below', async () => {
    const ctx = await setup();
    await InventoryItem.updateOne({ _id: ctx.cement._id }, { quantity: 5 });
    const results = await Promise.all(
      Array.from({ length: 12 }, () => allocate(ctx.engineer, { itemId: ctx.cement.id, projectId: ctx.project.id, quantity: 1 })),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(5);
    expect(results.filter((r) => r.status === 409)).toHaveLength(7);
    expect(await stockOf(ctx.cement.id)).toBe(0);
    expect(await Allocation.countDocuments()).toBe(5);
  });
});

describe('allocation is all-or-nothing (transaction)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('if saving the allocation record fails, the stock is NOT reduced', async () => {
    const ctx = await setup();
    jest.spyOn(Allocation, 'create').mockRejectedValueOnce(new Error('disk full'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined); // the error handler logs 500s

    const res = await allocate(ctx.admin, { itemId: ctx.cement.id, projectId: ctx.project.id, quantity: 4 });
    expect(res.status).toBe(500);
    expect(await stockOf(ctx.cement.id)).toBe(10); // rolled back
    expect(await Allocation.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments({ action: 'INVENTORY_ALLOCATED' })).toBe(0);
  });
});

describe('GET /api/inventory/allocations', () => {
  it('lists the allocation history with names, newest first, only for the own org', async () => {
    const ctx = await setup();
    const other = await Project.create({ orgId: ctx.orgA._id, name: 'Mall', createdBy: ctx.admin._id });
    await allocate(ctx.admin, { itemId: ctx.cement.id, projectId: ctx.project.id, quantity: 1 });
    await allocate(ctx.admin, { itemId: ctx.cement.id, projectId: other.id, quantity: 2 });
    await Allocation.create({ orgId: ctx.orgB._id, itemId: ctx.cementB._id, projectId: ctx.projectB._id, quantity: 7, allocatedBy: ctx.adminB._id });

    const res = await request(app).get('/api/inventory/allocations').set('Authorization', bearer(ctx.pm));
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.items[0]).toMatchObject({ quantity: 2, item: { name: 'Cement', unit: 'bag' }, project: { name: 'Mall' }, allocatedBy: { id: ctx.admin.id } });
    expect(res.body.items[1].project.name).toBe('Tower');
  });

  it('filters by project', async () => {
    const ctx = await setup();
    const other = await Project.create({ orgId: ctx.orgA._id, name: 'Mall', createdBy: ctx.admin._id });
    await allocate(ctx.admin, { itemId: ctx.cement.id, projectId: ctx.project.id, quantity: 1 });
    await allocate(ctx.admin, { itemId: ctx.cement.id, projectId: other.id, quantity: 2 });
    const res = await request(app).get(`/api/inventory/allocations?projectId=${other.id}`).set('Authorization', bearer(ctx.admin));
    expect(res.body.items.map((a: { quantity: number }) => a.quantity)).toEqual([2]);
  });

  it('SUPER_ADMIN reads across orgs; contractor gets 403; bad projectId gets 400', async () => {
    const ctx = await setup();
    await allocate(ctx.admin, { itemId: ctx.cement.id, projectId: ctx.project.id, quantity: 1 });
    await Allocation.create({ orgId: ctx.orgB._id, itemId: ctx.cementB._id, projectId: ctx.projectB._id, quantity: 7, allocatedBy: ctx.adminB._id });
    const all = await request(app).get('/api/inventory/allocations').set('Authorization', bearer(ctx.superAdmin));
    expect(all.body.items).toHaveLength(2);
    expect((await request(app).get('/api/inventory/allocations').set('Authorization', bearer(ctx.contractor))).status).toBe(403);
    expect((await request(app).get('/api/inventory/allocations?projectId=zzz').set('Authorization', bearer(ctx.admin))).status).toBe(400);
  });
});
